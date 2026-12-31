#!/usr/bin/env python3
"""Build the NS Savannah operating manual from the ship's own papers. Run: python3 -I tools/nss_manual.py
Reads the archive (Mac only, not in git) and our reconstructed chapters in Blueprint/nss_manual/.
Writes <archive>/operating_manual/index.html. THE RESULT IS NOT FOR THE REPO: rights to the ship's texts are not settled.
The website owner's notes (class "ed") and his footer are his copyright: they are left out.
Every typing fix is in FIX below and is listed in the manual. A technical doubt is never fixed, only noted (DOUBT)."""
import glob, html, os, re, shutil, subprocess, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
A = os.path.expanduser(os.environ.get('NSS_ARCHIVE', '~/dev/Reactor_Dynamics/inbox/sources/savannah'))
P, OUT = os.path.join(A, 'procedures_site'), os.path.join(A, 'operating_manual')
SWIFT = '''import Foundation
import PDFKit
import AppKit
let a = CommandLine.arguments
let doc = PDFDocument(url: URL(fileURLWithPath: a[1]))!
for s in a[3...] { let n = Int(s)!; let page = doc.page(at: n-1)!; let b = page.bounds(for: .mediaBox); let k = 1500/max(b.width, b.height)
 let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: Int(b.width*k), pixelsHigh: Int(b.height*k), bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
 let c = NSGraphicsContext(bitmapImageRep: rep)!; NSGraphicsContext.current = c; let g = c.cgContext
 g.setFillColor(CGColor(red: 1, green: 1, blue: 1, alpha: 1)); g.fill(CGRect(x: 0, y: 0, width: b.width*k, height: b.height*k)); g.scaleBy(x: k, y: k); page.draw(with: .mediaBox, to: g); c.flushGraphics()
 try! rep.representation(using: .jpeg, properties: [.compressionFactor: 0.6])!.write(to: URL(fileURLWithPath: a[2] + "_p\\(n).jpg")) }
'''
FIX = [('EFP_PP-21_SL-37', a, b) for a, b in [('tak out', 'take out'), ('hext', 'next'), ('spend ion', 'spent ion'), ('Repare', 'Repair'), ('letdwn', 'letdown'), ('operat ethe', 'operate the'), ('fleaning', 'cleaning'), ('accross', 'across'), ('adjuect', 'adjust'), ('betweenthe', 'between the'), ('Pumpe', 'Pump'), ('OPeration', 'Operation')]] + \
      [('EFP_PS_PE', a, b) for a, b in [('assiciated', 'associated'), ('deffective', 'defective'), ('sprage', 'spray'), ('intermittant', 'intermittent'), ('vavles', 'valves'), ('our their instrument', 'or their instrument'), ('undesireability', 'undesirability'), ('load chances', 'load changes'), ('corrected ant tested', 'corrected and tested'), ('PRessure', 'Pressure')]] + \
      [('EFP_PR', 'reactor plan in', 'reactor plant in'), ('EFP_PR', 'dump ton control', 'dump to control'), ('EFP_PR', 'incontrollable', 'uncontrollable'),
       ('EFP_CW-47', 'pump cam be', 'pump can be'), ('EFP_CC-49', 'level dies not', 'level does not'), ('EFP_CA-SSA-85', 'airpressure', 'air pressure'), ('EFP_CA-SSA-85', 'or, od not', 'or, do not'), ('EFP_CA-SSA-85', 'start he EDG', 'start the EDG'),
       ('EFP_ED-52', 'when all rods is', 'when all rods is'), ('EFP_RV-50', 'exhaust van', 'exhaust fan'), ('EOP_7', '10 pisg', '10 psig'), ('EOP_7', 'clsoe', 'close'), ('EOP_7', 'actutated', 'actuated'), ('EOP_11', 'to unsure that', 'to ensure that'), ('EOP_11', 'chill shocking', 'chill shocking'),
       ('EOP_8', 'Causes for an Limitations', 'Causes for and Limitations'), ('EOP_8', 'relieve valves', 'relief valves'), ('SOP_1104', 'Withdrawl', 'Withdrawal'), ('SOP_1101', '(But T1)', '(Bus T1)'), ('SOP_1101', 'rot seal', 'rod seal'), ('SOP_1101', 'scream signal', 'scram signal'), ('SOP_1101', 'require to PS pumps', 'require two PS pumps'), ('SOP_1101', 'SOP $311', 'SOP #311'), ('SOP_1101', '^110', '#6110'), ('SOP_1101', 'ant particular', 'any particular'), ('SOP_1101', 'my be authorized', 'may be authorized'), ('EFP_SW-60', 'One valve CW-47V', 'Open valve CW-47V'), ('POS_RC_04', 'Measure ment', 'Measurement'), ('POS_RC_04', 'decay head', 'decay heat'), ('POS_RS-101', 'system mist be', 'system must be'),
       ('POS_CC-CI-49', 'never entry or', 'never enter or'), ('POS_CRD-86', 'Exersize', 'Exercise'), ('POS_CRD-86', 'maxiumum', 'maximum'), ('POS_SP-28', 'holdown', 'holddown'), ('POS_RM-83', 'Contaiment', 'Containment'), ('EOP_1', 'Containement', 'Containment'), ('EPL_03', 'assisg', 'assist'), ('EPL_02', 'flamable', 'flammable')]
FIX = [f for f in FIX if f[1] != f[2]]
DOUBT = [('SOP_1101', 'SOP #311 in Pre-critical checks: the printed number is short of a digit.'),
         ('SOP_1101', 'Step 14c drops pressure "with less than 225 F" for spray. At 240 F and full pressure the difference is already larger, so spray is barred and the drop must come from the heaters.'),
         ('POS_PP-21_SL-37', '"thirty (3) minutes": probably 30. Surge tank 140 F normal against 130 F minimum may be swapped.'),
         ('POS_PD-31', 'Console makeup pump PD-P1: the desk label is PD-P2.'),
         ('POS_PW-51', '"mmho/cm^2": probably micromho per cm.'),
         ('POS_CA-SSA-85', 'Service air standby starts at 235, above the 230 of the lead unit: one is a slip.'),
         ('POS_RC_04', '"80 (3) megawatts" is not explained.'),
         ('SA2', 'The cooldown chart on scan page 102 prints makeup of 31 GPM. The pump gives 31 gallons an hour (DK-48; Sea Trials pump data).'),
         ('EOP_1', 'C8 names PP-C1 twice: the second is probably PP-C2. I.9b "condensing leak level" is probably tank level.'),
         ('EOP_2', 'A6 calls loss of instrument air EOP 6: it is EOP 4. D names canned pump DP-P2: probably DK-P2.'),
         ('EOP_3', 'B1c lists PS-6V and PS-5V or PS-4V and PS-3V out of order: starboard is 6V and 5V, port 4V and 3V.'),
         ('EOP_7', 'Table II gives SL-8V as the containment vent. It is the seal return; the line for WL-20V was probably merged into it.'),
         ('EOP_8', 'B5, boiler level at 9 inches: plus or minus is not said.'),
         ('EOP_9', 'It goes from A to C. Section B is missing.'),
         ('EFP_PP-21_SL-37', 'C4, bypass valve PS-34V: probably PP-34V.'),
         ('EOP_7', 'Table I gives "PP-2V, CC-9V: loss of pilot actuated pressure relief valve. PR-2V closes." The first tag should probably be PR-2V.'),
         ('POS_CC-CI-49', 'It has the steam stops shut by themselves on containment isolation. The 1964 license, EOP 7 and the final safety report do not. The simulator follows the license.'),
         ('EOP_8', 'One loop with two pumps at half speed: 20 percent here, 21.5 in the 1961 chapter. Use the later paper.'),
         ('SA2', 'The 1961 chapter is for a 69 MW rating, scrams at 25 and 130 percent, 540 F and 1,500 psi. The 1964 license and the 1965 procedures replace those numbers.')]
def die(m): sys.exit('nss_manual: ' + m)
def page_text(doc, n):
    t = subprocess.run([sys.executable, '-I', os.path.join(ROOT, 'tools/nss_db.py'), 'page', doc, str(n)], capture_output=True, text=True).stdout
    return '\n'.join(t.split('\n')[1:])
SA1, S5A, S5B = 'SA1_Engineering_and_Construction_1960', 'SA5_Part1_Sea_Trials_1962', 'SA5_Part2_Reactor_Systems_Tests_1962'
# Figures by section: ('scan', report, pages, caption) - fold-outs are several pages, shown side by side; ('dwg', file, caption)
FIG = {
 'ts': [('scan', SA1, [137], 'Arrangement in the containment vessel'), ('scan', SA1, [197, 198, 200], 'Reactor vessel and internals'), ('scan', SA1, [213], 'Core, with uranium-235 percent'), ('scan', S5B, [98], 'Core positions, detectors and sources, as loaded'),
        ('scan', S5A, [75], 'Control rod drive'), ('scan', SA1, [317], 'Control rod scram system'), ('dwg', 'SC-48-4', 'Primary system'), ('dwg', 'plant_crop', 'Whole reactor plant on one drawing'), ('scan', SA1, [85, 86, 88], 'Heat balance, normal power'), ('scan', SA1, [89, 90, 92], 'Heat balance, maximum power'),
        ('scan', SA1, [386, 388, 390], 'Main and auxiliary steam'), ('scan', SA1, [391, 392, 394], 'Boiler feed'), ('scan', SA1, [395, 396, 398], 'Circulating water'), ('scan', SA1, [93, 94, 96, 98], 'Engine room, plan'), ('scan', SA1, [117], 'Control room'), ('scan', SA1, [118], 'Main console'),
        ('scan', SA1, [295, 296], 'Intermediate range channels'), ('scan', SA1, [297, 298], 'Power range channels'), ('scan', SA1, [341, 342], 'Reactor safety system'), ('scan', SA1, [215], 'Power limit against flow (1960 design)')],
 'sa2': [('scan', S5B, [135], 'Measured: primary flow after the pumps trip'), ('scan', S5B, [165], 'Measured: 60 percent to base load, rods left alone'), ('scan', S5B, [166], 'Measured: 100 percent to base load, rods used')],
 'SOP_1104': [('dwg', 'SOP_1104_datasheet', 'Startup data sheet'), ('scan', S5B, [105], 'Nuclear instrument overlap, measured'), ('scan', S5B, [113], 'X rod worth, measured'), ('scan', S5B, [151], 'A group worth, measured')],
 'SOP_1101': [('dwg', 'POS_PS_PE_fig_3', 'Heatup and cooldown limits, full pump operation (PS-09, PE-15)')],
 'POS_DK-48': [('scan', SA1, [259, 260], 'Emergency cooling system')],
 'POS-SW-60': [('scan', SA1, [265, 266], 'Intermediate cooling system')],
 'POS_CRD-86': [('scan', SA1, [317], 'Control rod scram system'), ('scan', S5A, [75], 'Control rod drive')],
 'man': [('scan', S5A, [168], 'Quick reversal, sea trial')],
}
SYS = {'PS': ['SC-48-4', 'PS-09-J-381', 'SC-48-313', 'POS_PS_PE_fig_2', 'POS_PS_PE_fig_3', 'PE-15-J-405', 'SC-48-3', 'SC-48-320'], 'PP': ['PP-21-J-375', 'SC-48-14', 'SC-48-322', 'SC-48-17', 'SC-48-323'], 'SL': [], 'PR': ['SC-48-15', 'SC-48-321'], 'WL': ['WL-39-J-395', 'SC-48-325'],
       'SA': ['SA-24-J-383'], 'SP': ['SP-28-J-401', 'SC-48-24'], 'RM': ['POS_RM-83_fig_1', 'POS_RM-83_fig_2', 'POS_RM-83_fig_3', 'POS_RM-83_fig_4', 'RM-283-F-156', 'RM-283-F-190'], 'PD': ['SC-48-315'], 'WD': ['WD-32-F-380'], 'LO': ['LO-12-J-417'], 'BS': ['BS-5-J-238', 'SC-48-329', 'SL-48-32B'], 'NNI': ['NNI-85-J-390'], 'HA': ['SC-48-11'], 'CC': ['SC-48-6', 'SC-48-316']}
NAME = {'PS-09-J-381': 'Primary system, staff drawing', 'SC-48-4': 'Primary system', 'SC-48-313': 'Primary system instruments', 'POS_PS_PE_fig_2': 'Pressurizer level gauge against real level, by temperature', 'POS_PS_PE_fig_3': 'Heatup and cooldown limits', 'PE-15-J-405': 'Pressurizer, staff drawing', 'SC-48-3': 'Primary pressurizing system', 'SC-48-320': 'Pressurizing system instruments',
        'PP-21-J-375': 'Purification, staff drawing', 'SC-48-14': 'Primary loop purification', 'SC-48-322': 'Purification instruments', 'SC-48-17': 'Buffer seal system', 'SC-48-323': 'Buffer seal instruments', 'SC-48-15': 'Relief system', 'SC-48-321': 'Relief system instruments', 'WL-39-J-395': 'Waste gas, staff drawing', 'SC-48-325': 'Gaseous waste instruments',
        'SA-24-J-383': 'Sampling, staff drawing', 'SP-28-J-401': 'Soluble poison, staff drawing', 'SC-48-24': 'Soluble poison system', 'POS_RM-83_fig_1': 'Channel 5', 'POS_RM-83_fig_2': 'Channel 6', 'POS_RM-83_fig_3': 'Channels 8, 10, 12', 'POS_RM-83_fig_4': 'Channels 9, 11, 13', 'RM-283-F-156': 'Radiation monitoring', 'RM-283-F-190': 'Radiation monitoring, power', 'SC-48-315': 'Drain and waste collection instruments',
        'WD-32-F-380': 'Waste discharge', 'LO-12-J-417': 'Lubricating oil', 'BS-5-J-238': 'Boiler steam, staff drawing', 'SC-48-329': 'Steam plant instruments', 'SL-48-32B': 'Boiler chemical injection', 'NNI-85-J-390': 'Plant instruments', 'SC-48-11': 'Hydrogen addition', 'SC-48-6': 'Containment cooling', 'SC-48-316': 'Containment cooling instruments', 'TSML-J-407': 'Combined reactor plant', 'SC-48-23': 'Contaminated condensate', 'SC-48-338': 'Contaminated condensate instruments', 'plant_crop': 'Whole reactor plant', 'SOP_1104_datasheet': 'Startup data sheet'}
SHORT = {SA1: 'Safety Assessment I, 1960', S5A: 'Sea Trials, 1962', S5B: 'Reactor Systems Tests, 1962'}
shown = []
def dwg(f, cap=None):
    src, small = os.path.join(P, f + '.png'), os.path.join(OUT, 'pages', f + '.jpg')
    if not os.path.exists(src): die('no drawing ' + f)
    if not os.path.exists(small): subprocess.run(['sips', '-s', 'format', 'jpeg', '-s', 'formatOptions', '60', '-Z', '2400', src, '--out', small], check=True, capture_output=True)
    shown.append(f)
    return '<figure><a href="../procedures_site/%s.png"><img loading="lazy" src="pages/%s.jpg" alt="%s"></a><figcaption><b>%s.</b> %s. Click for full size.</figcaption></figure>' % (f, f, NAME[f], cap or NAME[f], f.replace('_', ' '))
def figures(i, bin_):
    h = ''
    for x in FIG.get(i, []):
        if x[0] == 'dwg': h += dwg(x[1], x[2]); continue
        doc, pages, cap = x[1:]; tag = 'fig_' + doc[:9].replace('_', '')
        miss = [p for p in pages if not os.path.exists(os.path.join(OUT, 'pages', '%s_p%d.jpg' % (tag, p)))]
        if miss: subprocess.run([bin_, os.path.join(A, doc + '.pdf'), os.path.join(OUT, 'pages', tag)] + [str(p) for p in miss], check=True)
        shown.append('%s p%s' % (doc, pages[0]))
        h += '<figure><div class="fold">%s</div><figcaption><b>%s.</b> %s, scan page%s %s</figcaption></figure>' % (''.join('<a href="pages/%s_p%d.jpg"><img loading="lazy" src="pages/%s_p%d.jpg" alt="%s, sheet %d"></a>' % (tag, p, tag, p, cap, k + 1) for k, p in enumerate(pages)), cap, SHORT[doc], 's' if len(pages) > 1 else '', ', '.join(map(str, pages)))
    if i.startswith('POS'):
        for k, l in SYS.items():
            if re.search(r'(^|[_-])%s([_-]|$)' % k, i[3:]): h += ''.join(dwg(f) for f in l)
    return '<h3>Charts and figures</h3>' + h if h else ''
used = []
def ship(name, ids):
    s = open(os.path.join(P, name + '.html'), errors='replace').read()
    title = re.sub(r'\s+', ' ', html.unescape(re.search(r'<title>(.*?)</title>', s, re.S).group(1))).strip()
    s = re.sub(r'.*?<body>', '', s, flags=re.S)
    s = re.sub(r'<p class="?ed"?.*?(?=<(?:li|p|h\d|ul|/ul|table|/table|hr|pre)\b)', '', s, flags=re.S)
    s = re.sub(r'<(li|h\d|td) class="?ed"?.*?(?=<(?:li|p|h\d|ul|/ul|table|/table|tr|/tr|hr|pre)\b)', '', s, flags=re.S)
    s = re.sub(r'(<hr>)?\s*My text (?:and markup )?copyright.*', '', s, flags=re.S)
    if 'Tommy Johnson' in s or 'class="ed"' in s or 'class=ed' in s: die('site owner text left in ' + name)
    for f, a, b in FIX:
        if f == name:
            k = s.count(a)
            if not k: die('fix not found: %s %r' % (f, a))
            s = s.replace(a, b); used.append((title, a, b, k))
    s = re.sub(r'<(?=[\d ])', '&lt;', s)
    def link(m):
        h = m.group(1); base = re.sub(r'\.html.*', '', h)
        if base in ids: return '<a href="#%s">' % base
        if os.path.exists(os.path.join(P, h)): return '<a href="../procedures_site/%s">' % h
        return '<a>'
    s = re.sub(r'<a\s+href="?([^">]+)"?[^>]*>', link, s)
    s = re.sub(r'<img[^>]*>', '', s)
    return title, s
def md(path):
    out, tab, li = [], [], None
    def inl(x):
        x = html.escape(x, quote=False); x = re.sub(r'\*\*(.+?)\*\*', r'<b>\1</b>', x); x = re.sub(r'(?<!\*)\*([^*]+)\*(?!\*)', r'<i>\1</i>', x); return re.sub(r'`([^`]+)`', r'<code>\1</code>', x)
    def flush():
        nonlocal tab, li
        if tab:
            rows = [[c.strip() for c in r.strip().strip('|').split('|')] for r in tab if not re.match(r'^\|[-| ]+\|$', r)]
            out.append('<table><tr>' + ''.join('<th>%s</th>' % inl(c) for c in rows[0]) + '</tr>' + ''.join('<tr>' + ''.join('<td>%s</td>' % inl(c) for c in r) + '</tr>' for r in rows[1:]) + '</table>'); tab = []
        if li: out.append('</%s>' % li); li = None
    for l in open(path).read().split('\n'):
        if l.startswith('|'):
            if li: flush()
            tab.append(l); continue
        m = re.match(r'(\d+)\. (.*)', l); b = re.match(r'- (.*)', l); k = 'ol' if m else 'ul' if b else None
        if k:
            if tab or (li and li != k): flush()
            if not li: li = k; out.append('<%s%s>' % (k, ' start="%s"' % m.group(1) if m else ''))
            out.append('<li>' + inl((m.group(2) if m else b.group(1)))); continue
        flush(); h = re.match(r'(#+) (.*)', l)
        if h: out.append('<h%d>%s</h%d>' % (len(h.group(1)) + 1, inl(h.group(2)), len(h.group(1)) + 1))
        elif l.strip(): out.append('<p>%s</p>' % inl(l))
    flush(); return '\n'.join(out)
def scans(pdf, tag, doc, pages, bin_):
    miss = [p for p in pages if not os.path.exists(os.path.join(OUT, 'pages', '%s_p%d.jpg' % (tag, p)))]
    if miss: subprocess.run([bin_, os.path.join(A, pdf), os.path.join(OUT, 'pages', tag)] + [str(p) for p in miss], check=True)
    return ''.join('<figure id="%s_p%d"><img loading="lazy" src="pages/%s_p%d.jpg" alt="%s, scan page %d"><figcaption>Scan page %d <details><summary>Machine-read text, for searching; not corrected</summary><pre>%s</pre></details></figcaption></figure>' % (tag, p, tag, p, tag, p, p, html.escape(page_text(doc, p))) for p in pages)
def main():
    os.makedirs(os.path.join(OUT, 'pages'), exist_ok=True)
    src, bin_ = os.path.join(OUT, 'pages', 'render.swift'), os.path.join(OUT, 'pages', 'render')
    if not os.path.exists(bin_): open(src, 'w').write(SWIFT); subprocess.run(['swiftc', '-O', src, '-o', bin_], check=True)
    names = [os.path.basename(f)[:-5] for f in glob.glob(P + '/*.html')]
    pick = lambda pre: sorted((n for n in names if n.startswith(pre)), key=lambda n: [int(x) if x.isdigit() else x for x in re.split(r'(\d+)', n)])
    sop, pos, eop, efp, epl = pick('SOP'), pick('POS'), pick('EOP'), pick('EFP'), pick('EPL'); ids = set(sop + pos + eop + efp + epl)
    toc, body = [], []
    def part(no, name, kind, note=''):
        i = 'part%d' % no; toc.append('<li><a href="#%s"><b>%d. %s</b></a> <span class="%s">%s</span><ul>' % (i, no, name, kind.split()[0].lower(), kind)); body.append('<h1 id="%s">%d. %s</h1><p class="tag %s">%s</p>%s' % (i, no, name, kind.split()[0].lower(), kind, '<p class="our">%s</p>' % note if note else ''))
    def add(i, title, h): toc.append('<li><a href="#%s">%s</a>' % (i, html.escape(title))); body.append('<section id="%s">%s%s</section>' % (i, h, figures(i, bin_)))
    def many(l):
        for n in l: t, h = ship(n, ids); add(n, t, '<div class="ship">' + h + '</div>')
    part(1, 'Plant and limits', 'ORIGINAL, 1964', 'Technical Specifications of the license, as scanned.')
    add('ts', 'Technical Specifications', scans('Technical_Specifications_1964.pdf', 'ts', 'Technical_Specifications_1964', range(1, TS + 1), bin_))
    part(2, 'Standard operations', 'ORIGINAL, 1961', 'Safety Assessment Volume II, Chapter VI, as scanned: limits, warmup, startup, power, port, shutdown, one loop. Written for 69 MW: where a later paper in this manual differs, the later one holds.')
    add('sa2', 'Standard Operations', scans('SA2_Operations_1961.pdf', 'sa2', 'SA2_Operations_1961', range(96, 128), bin_))
    part(3, 'Heatup and reactor startup', 'ORIGINAL, 1965'); many(sop)
    part(4, 'Maneuvering and running at sea', 'RECONSTRUCTED'); add('man', 'Maneuvering', md(os.path.join(ROOT, 'Blueprint/nss_manual/maneuvering.md')))
    part(5, 'Plant Operating Standards', 'ORIGINAL', 'One paper per system. RC-04 has normal shutdown and cooldown.'); many(pos)
    part(6, 'Alarm response', 'RECONSTRUCTED'); add('alarms', 'Alarm windows', md(os.path.join(ROOT, 'Blueprint/nss_manual/alarms.md')))
    part(7, 'Emergency Operating Procedures', 'ORIGINAL, 1963 to 1964'); many(eop)
    part(8, 'Equipment Failure Procedures', 'ORIGINAL, 1962'); many(efp)
    part(9, 'Emergency plans', 'ORIGINAL'); many(epl)
    part(10, 'Drawings and forms', 'ORIGINAL')
    left = [f for f in NAME if f not in shown]
    add('drawings', 'Other drawings', ''.join(dwg(f) for f in left))
    miss = [f for f in (os.path.basename(x)[:-4] for x in glob.glob(P + '/*.png')) if f not in NAME and f != 'plant_crop_thumbnail']
    if miss: die('drawings not placed: ' + ', '.join(miss))
    part(11, 'Editor\'s notes', 'OURS')
    add('gaps', 'What is missing', '<ul>' + ''.join('<li>' + x for x in ['Operating Manual, three volumes, 1960 (BAW-600-0048): no copy found.', 'SOP 1101 appendices A to H; SOP 1100, 2130 (seals), 3102 (emergency cooling), 3153 (sampling), 4101 (main engine), 5100 (boilers).', 'The operating standard for intermediate cooling, CW-47.', 'The band curve for the control group.']) + '</ul>')
    add('fixes', 'Typing errors corrected', '<table><tr><th>Paper</th><th>Was</th><th>Now</th><th>Times</th></tr>' + ''.join('<tr><td>%s</td><td>%s</td><td>%s</td><td>%d</td></tr>' % tuple(html.escape(str(x)) if not isinstance(x, int) else x for x in u) for u in used) + '</table>')
    add('doubts', 'Doubts, not corrected', '<ul>' + ''.join('<li><a href="#%s">%s</a>: %s' % ('part2' if a == 'SA2' else a, a, html.escape(b)) for a, b in DOUBT) + '</ul>')
    css = 'body{font:16px/1.5 Georgia,serif;margin:0;color:#111;background:#fff}nav{position:fixed;inset:0 auto 0 0;width:300px;overflow:auto;background:#f3f1ea;padding:16px;box-sizing:border-box;font:13px/1.4 system-ui}nav ul{padding-left:14px}main{margin-left:300px;padding:24px 40px;max-width:900px}section{border-top:1px solid #bbb;margin-top:32px;padding-top:8px}h1{font-size:28px}h2{font-size:22px}table{border-collapse:collapse;font-size:14px;display:block;overflow-x:auto}td,th{border:1px solid #999;padding:4px 8px;text-align:left;vertical-align:top}pre{overflow-x:auto;font-size:13px}img{max-width:100%;border:1px solid #ccc}.ship ul{list-style:none;padding-left:22px}figure{margin:16px 0}.fold{display:flex;gap:2px;overflow-x:auto}.fold a{flex:1 0 0;min-width:260px}figcaption{font:13px system-ui}.reconstructed{color:#8a3b00}.original{color:#1c4f1c}.ours,.our{color:#444}.tag{font:bold 14px system-ui}nav span{font-size:11px}@media(max-width:800px){nav{position:static;width:auto}main{margin:0;padding:16px}}@media print{nav{display:none}main{margin:0}section{break-before:page}}'
    front = '<h1>N.S. Savannah operating manual</h1><p>Compiled from the ship\'s own papers, 1961 to 1965. <b>ORIGINAL</b> parts are the ship\'s text, unchanged except for the typing errors listed at the end. <b>RECONSTRUCTED</b> parts are ours, in the same form, with a source for each step.</p><p><b>When two papers differ, the later date holds:</b> 1965 procedures, then the 1964 license and emergency procedures, then 1962 standards, then the 1961 chapter.</p><p>For the simulator only. Private copy: rights to the ship\'s texts are not settled. Transcriptions from the procedures website of the N.S. Savannah; its owner\'s own notes are left out.</p>'
    doc = '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>N.S. Savannah operating manual</title><style>%s</style></head><body><nav><b>Contents</b><ul>%s</ul></nav><main>%s%s</main></body></html>' % (css, ''.join(('</ul></li>' if i and t.startswith('<li><a href="#part') else '') + t for i, t in enumerate(toc)) + '</ul></li>', front, ''.join(body))
    bad = sorted(set(re.findall(r'href="#([^"]+)"', doc)) - set(re.findall(r'id="([^"]+)"', doc)))
    if bad: die('dead links: ' + ', '.join(bad))
    open(os.path.join(OUT, 'index.html'), 'w').write(doc)
    w = lambda l: len(l)
    print('manual: %d originals (%d SOP, %d POS, %d EOP, %d EFP, %d plans), %d scan pages, 2 reconstructed, %d figures, %d fixes, %d KB' % (w(ids), w(sop), w(pos), w(eop), w(efp), w(epl), TS + 32, len(set(shown)), w(used), len(doc) // 1024)); print(os.path.join(OUT, 'index.html'))
TS = 53
if __name__ == '__main__': main()
