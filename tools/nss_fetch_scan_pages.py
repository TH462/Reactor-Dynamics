"""Pulls single page images out of a large scanned PDF on a web server, without downloading the PDF.
Run:   python3 -I tools/nss_fetch_scan_pages.py URL FOLDER CAP_MB PAGE[,PAGE...]
Pages are PDF page numbers ("scan 118" in Blueprint/NS_SAVANNAH.md). Needs pypdf and curl, and a server that serves byte ranges (nrc.gov does).
Stops at CAP_MB. Fetched blocks are kept in FOLDER/cache, so a second run costs little."""
import io, os, re, subprocess, sys
import pypdf

if len(sys.argv) != 5:
    sys.exit(__doc__)
URL, OUT, CAP, PAGES = sys.argv[1], sys.argv[2], int(float(sys.argv[3]) * 1e6), [int(x) for x in sys.argv[4].split(',')]
BLOCK = 32768
AGENT = ['-A', 'source-list-fetch/1.0']
CACHE = os.path.join(OUT, 'cache')
os.makedirs(CACHE, exist_ok=True)
head = subprocess.run(['curl', '-sSIL', '-m', '60', *AGENT, URL], capture_output=True, text=True).stdout
lengths = re.findall(r'(?im)^content-length:\s*(\d+)', head)
if not lengths or int(lengths[-1]) < BLOCK:
    sys.exit('No usable file size from the server')
SIZE = int(lengths[-1])


class Remote(io.RawIOBase):
    pos = got = 0

    def readable(self): return True
    def seekable(self): return True
    def tell(self): return self.pos

    def seek(self, off, whence=0):
        self.pos = off + (0, self.pos, SIZE)[whence]
        return self.pos

    def block(self, i):
        path = os.path.join(CACHE, str(i))
        if not os.path.exists(path):
            a, b = i * BLOCK, min(SIZE, (i + 1) * BLOCK) - 1
            if self.got + b - a + 1 > CAP:
                sys.exit(f'Stopped at the {CAP} byte cap')
            r = subprocess.run(['curl', '-sS', '-f', '-m', '60', *AGENT, '-r', f'{a}-{b}', '--max-filesize', str(BLOCK + 1), URL], capture_output=True)
            if r.returncode or len(r.stdout) != b - a + 1:
                sys.exit(f'Range request failed: curl {r.returncode}, {len(r.stdout)} bytes. {r.stderr[:200]}')
            self.got += len(r.stdout)
            with open(path + '.tmp', 'wb') as f:
                f.write(r.stdout)
            os.replace(path + '.tmp', path)
        with open(path, 'rb') as f:
            return f.read()

    def read(self, n=-1):
        n = max(0, SIZE - self.pos if n is None or n < 0 else min(n, SIZE - self.pos))
        parts = []
        while n > 0:
            i, off = divmod(self.pos, BLOCK)
            d = self.block(i)[off:off + n]
            parts.append(d)
            self.pos += len(d)
            n -= len(d)
        return b''.join(parts)

    def readinto(self, buf):
        d = self.read(len(buf))
        buf[:len(d)] = d
        return len(d)


def find(node, k):
    """Page k by the page tree's own counts. Listing all pages would read the whole file."""
    if node.get('/Count') == len(node['/Kids']):  # only pages here: go straight to it
        return node['/Kids'][k].get_object()
    for kid in node['/Kids']:
        kid = kid.get_object()
        tree = kid.get('/Type') == '/Pages'
        n = kid.get('/Count', 1) if tree else 1
        if k < n:
            return find(kid, k) if tree else kid
        k -= n
    sys.exit('No such page')


remote = Remote()
root = pypdf.PdfReader(remote, strict=False).trailer['/Root'].get_object()['/Pages'].get_object()
print(root.get('/Count'), 'pages')
for p in PAGES:
    if p < 1:
        sys.exit('Pages count from 1')
    top = page = find(root, p - 1)
    while '/Resources' not in top:
        top = top['/Parent'].get_object()
    objects = top['/Resources'].get_object().get('/XObject')
    for name, ref in (objects.get_object() if objects else {}).items():
        o = ref.get_object()
        if o.get('/Subtype') != '/Image':
            continue
        kind = str(o.get('/Filter'))
        ext = 'jpg' if 'DCT' in kind else 'jp2' if 'JPX' in kind else 'bin'
        dest = os.path.join(OUT, f"p{p}_{re.sub('[^A-Za-z0-9]', '', name)}.{ext}")
        with open(dest, 'wb') as f:
            f.write(o._data)
        print(p, o.get('/Width'), 'x', o.get('/Height'), dest, remote.got, 'bytes fetched')
