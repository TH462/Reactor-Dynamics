#!/usr/bin/env python3
"""nss_db.py: the NS Savannah database, one SQLite file built from the archive and the record. Standard library only.
  python3 tools/nss_db.py build               makes savannah.db again from scratch (about a minute)
  python3 tools/nss_db.py find WORDS [-n 20]  searches pages and facts;  "exact phrase"  WORD*  A OR B  all work
  python3 tools/nss_db.py page DOC N          prints one page;  DOC is part of a file name
  python3 tools/nss_db.py value UNIT LOW HIGH [WORD]   record values in a range, e.g.  value psig 1700 1800 heater
  python3 tools/nss_db.py stats               what is in it, and which pages read badly
Tables: documents (file, what, url, bytes, sha256, got, license, author, pages), pages (doc, page, how, confidence, text),
        facts (section, title, head, row, line) = every table row and bullet of NS_SAVANNAH.md, search (full text over both),
        quantities (fact, item, low, high, unit, year) = every number with a unit in a fact; low = high unless it is a range. Taken by
        pattern, so it can miss one or name the item badly: the fact's own line is the authority.
Page text comes from tools/nss_read_pages.swift. 'ocr' text was read by machine: CHECK A NUMBER ON THE PICTURE BEFORE USE."""
import glob, json, os, re, sqlite3, sys
A = os.path.expanduser(os.environ.get('NSS_ARCHIVE', '~/dev/Reactor_Dynamics/inbox/sources/savannah'))
DB, MD = os.path.join(A, 'savannah.db'), os.path.join(os.path.dirname(os.path.abspath(__file__)), '../Blueprint/NS_SAVANNAH.md')

def pages():
    """Best text of each page: (folder/file, page) -> record. Later copies of the same page lose to a more confident one."""
    best, broken = {}, 0
    for f in sorted(glob.glob(os.path.join(A, 'text', '*.jsonl'))):
        folder, name = re.sub(r'\.\d+of\d+\.jsonl$', '', os.path.basename(f)).split('__', 1)
        rel = name if folder == os.path.basename(A) else folder + '/' + name
        for l in open(f, encoding='utf8'):
            try: r = json.loads(l)
            except ValueError: broken += 1; continue
            k = (rel, r['page'])
            if k not in best or r['confidence'] > best[k]['confidence']: best[k] = r
    return best, broken

def facts():
    """Table rows (with their column heads) and bullets of the record, each under its section number."""
    sec = title = ''; head = None; prev = ''
    for n, l in enumerate(open(MD, encoding='utf8'), 1):
        l = l.rstrip('\n')
        if m := re.match(r'#{1,4} (?:([\d.]+[a-z]?)\.? )?(.*)', l): sec, title, head = (m[1] or sec if l.startswith('###') else m[1] or ''), m[2], None
        elif re.match(r'\|[\s:|-]+\|$', l): head = prev
        elif l.startswith('|'):
            if head: yield sec, title, head, l, n
        elif re.match(r'\s*([-*]|\d+\.) ', l): yield sec, title, '', l.strip(), n
        if not l.startswith('|'): head = None
        prev = l

UNITS = ['psig', 'psia', 'psi', 'MPa', 'MWt', 'MW', 'kW', 'hp', 'shp', 'lb/hr', 'gpm', 'gal', 'cfm', 'rpm', 'ft³', 'ft2', 'ft²', 'ft', 'in', 'lb', '°F', 'F', '°C', 'C', '%', 'ppm', 'micromho', 'knots', 'kn', 'V', 'A', 's', 'sec', 'min', 'h', 'hr', 'hours']
NUM = r'[-+]?\d{1,3}(?:,\d{3})+(?:\.\d+)?|[-+]?\d+(?:\.\d+)?'
QTY = re.compile(r'(?<![\w.§-])(%s)(?:\s*(?:to|-|–)\s*(%s))?\s*(%s)(?![\w³²/])' % (NUM, NUM, '|'.join(re.escape(u) for u in sorted(UNITS, key=len, reverse=True))))
SAME = {'F': '°F', 'C': '°C', 'sec': 's', 'hr': 'h', 'hours': 'h', 'kn': 'knots', 'ft2': 'ft²', 'MWt': 'MW', 'shp': 'hp'}

def quantities(head, row):
    """(item, low, high, unit, year) of each number with a unit. The item is the row's first cell and the column's head."""
    cells = [x.strip(' *') for x in row.strip('|').split('|')] if row.startswith('|') else [row]
    heads = [x.strip(' *') for x in head.strip('|').split('|')] if head else ['']
    for i, x in enumerate(cells):
        h = heads[i] if i < len(heads) else ''; item = row[:90] if len(cells) == 1 else (cells[0] + ' / ' + h if i else cells[0])
        year = re.search(r'\b(19[56]\d)\b', x) or re.search(r'\b(19[56]\d)\b', h)
        for m in QTY.finditer(x.replace('**', '')):
            a, b = (float(v.replace(',', '')) if v else None for v in m.group(1, 2))
            if b is not None and b < a: a = b if b < 0 else a; b = max(a, b)
            yield item, a, a if b is None else b, SAME.get(m[3], m[3]), int(year[1]) if year else None

def build():
    man = json.load(open(os.path.join(A, 'MANIFEST.json'))); best, broken = pages()
    if not best: sys.exit('No page text in ' + os.path.join(A, 'text') + '. Run nss_read_pages first.')
    tmp = DB + '.tmp'
    if os.path.exists(tmp): os.remove(tmp)
    c = sqlite3.connect(tmp)
    c.executescript('''CREATE TABLE documents(id INTEGER PRIMARY KEY, file TEXT UNIQUE, what TEXT, url TEXT, bytes INT, sha256 TEXT, got TEXT, license TEXT, author TEXT, pages INT);
      CREATE TABLE pages(doc INT REFERENCES documents, page INT, how TEXT, confidence REAL, text TEXT, PRIMARY KEY(doc, page));
      CREATE TABLE facts(id INTEGER PRIMARY KEY, section TEXT, title TEXT, head TEXT, row TEXT, line INT);
      CREATE TABLE quantities(fact INT REFERENCES facts, item TEXT, low REAL, high REAL, unit TEXT, year INT);
      CREATE VIRTUAL TABLE search USING fts5(body, kind UNINDEXED, ref UNINDEXED, page UNINDEXED, tokenize="porter unicode61");''')
    ids, count = {}, {}
    for (f, _), r in best.items(): count[f] = r['pages']
    for f in sorted(set(man) | set(count)):
        if f.endswith('.txt') or f.startswith('text/') or f.startswith('savannah.db'): continue
        m = man.get(f, {})
        ids[f] = c.execute('INSERT INTO documents(file,what,url,bytes,sha256,got,license,author,pages) VALUES(?,?,?,?,?,?,?,?,?)',
            (f, m.get('what'), m.get('url'), m.get('bytes'), m.get('sha256'), m.get('got'), m.get('license'), m.get('author'), count.get(f))).lastrowid
    for (f, p), r in sorted(best.items()):
        c.execute('INSERT INTO pages VALUES(?,?,?,?,?)', (ids[f], p, r['how'], r['confidence'], r['text']))
        c.execute('INSERT INTO search VALUES(?,?,?,?)', (r['text'], 'page', ids[f], p))
    for s, t, h, row, n in facts():
        i = c.execute('INSERT INTO facts(section,title,head,row,line) VALUES(?,?,?,?,?)', (s, t, h, row, n)).lastrowid
        c.execute('INSERT INTO search VALUES(?,?,?,?)', (f'{t} {h} {row}', 'fact', i, n))
        c.executemany('INSERT INTO quantities VALUES(?,?,?,?,?,?)', [(i, *q) for q in quantities(h, row)])
    c.commit(); c.close(); os.replace(tmp, DB)
    if broken: print(f'{broken} broken lines of page text skipped: run nss_read_pages again')
    stats()

def opened():
    if not os.path.exists(DB): sys.exit('No database yet: python3 tools/nss_db.py build')
    return sqlite3.connect('file:' + DB + '?mode=ro', uri=True)

def stats():
    c = opened(); one = lambda q: c.execute(q).fetchone()[0]
    print(f"{one('SELECT count(*) FROM documents')} documents, {one('SELECT count(*) FROM pages')} pages ({one('SELECT count(*) FROM pages WHERE how=' + chr(39) + 'ocr' + chr(39))} read by machine), {one('SELECT count(*) FROM facts')} facts from the record, {one('SELECT count(*) FROM quantities')} values with a unit")
    short = c.execute('SELECT file, pages, (SELECT count(*) FROM pages p WHERE p.doc=d.id) n FROM documents d WHERE pages > n').fetchall()
    for f, a, b in short: print(f'  NOT COMPLETE {f}: {b} of {a} pages')
    print(f"  {one('SELECT count(*) FROM documents WHERE pages IS NULL')} documents without page text; {one('SELECT count(*) FROM pages WHERE length(text)<20')} pages all but empty (drawings, photos, blanks); {one('SELECT count(*) FROM pages WHERE how=' + chr(39) + 'ocr' + chr(39) + ' AND length(text)>=20 AND confidence<0.6')} read badly (confidence under 0.6)")

def find(words, n):
    c = opened(); q = ' '.join(words)
    sql = "SELECT kind, ref, page, snippet(search,0,'[',']',' ... ',28) FROM search WHERE search MATCH ? AND kind=? ORDER BY rank LIMIT ?"
    def ask(q): return [r for k, m in (('fact', max(1, n // 3)), ('page', n)) for r in c.execute(sql, (q, k, m))]
    try: hits = ask(q)
    except sqlite3.OperationalError: hits = ask(' '.join('"' + w.replace('"', '') + '"' for w in q.split())) # words like PR-3V are not query syntax
    for k, ref, p, s in hits:
        s = re.sub(r'\s+', ' ', s)
        if k == 'fact': print('RECORD §%s, line %d: %s' % (c.execute('SELECT section FROM facts WHERE id=?', (ref,)).fetchone()[0], p, s))
        else: print('%s p %d (%s): %s' % (*c.execute('SELECT file, page, how FROM pages JOIN documents ON id=doc WHERE doc=? AND page=?', (ref, p)).fetchone(), s))
    if not hits: print('nothing found'); sys.exit(1)

def page(doc, n):
    rows = opened().execute('SELECT file, how, confidence, text FROM pages JOIN documents ON id=doc WHERE file LIKE ? AND page=?', (f'%{doc}%', int(n))).fetchall()
    if not rows: print('no such page'); sys.exit(1)
    for f, h, k, t in rows: print(f'--- {f} p {n} ({h}, confidence {k})\n{t}')

def value(unit, lo, hi, word=''):
    q = opened().execute("SELECT section, line, item, low, high, unit, year, row FROM quantities JOIN facts ON id=fact WHERE unit=? AND high>=? AND low<=? AND (item||' '||title||' '||row) LIKE ? ORDER BY low, line",
        (SAME.get(unit, unit), float(lo), float(hi), f'%{word}%')).fetchall()
    for s, n, item, a, b, u, y, row in q: print(f"§{s} line {n}: {a:g}{'' if a == b else f' to {b:g}'} {u}{f' ({y})' if y else ''} | {item} | {row[:140]}")
    if not q: print('nothing found'); sys.exit(1)

a = sys.argv[1:]
if a == ['build']: build()
elif a == ['stats']: stats()
elif len(a) in (4, 5) and a[0] == 'value': value(*a[1:])
elif len(a) == 3 and a[0] == 'page' and a[2].isdigit(): page(a[1], a[2])
elif len(a) > 1 and a[0] == 'find':
    n = 12
    if '-n' in a: i = a.index('-n'); n = int(a[i + 1]); del a[i:i + 2]
    find(a[1:], n)
else: print(__doc__); sys.exit(2)
