"""Adds past home price growth to every row of the site's zip files: the 10-year and 20-year rate a year, in percent (null if missing).
Uses FHFA's annual three-digit zip index, which is steadier than the five-digit one (20147 alone moved 9% down in one year on few sales).
Usage: python3 past.py <FHFA hpi_at_zip3.xlsx> <site/zips folder>. Run after near.py."""
import sys, json, glob, collections, statistics as S, openpyxl
H = collections.defaultdict(dict); head = None
for r in openpyxl.load_workbook(sys.argv[1], read_only=True).worksheets[0].iter_rows(values_only=True):
    if head is None:
        if r[0] and 'Year' in [str(c).strip() for c in r[:4]]: head = [str(c).strip() for c in r[:6]]; print(head)
        continue
    try: H[str(r[0]).strip().zfill(3)][int(r[1])] = float(r[3])
    except (TypeError, ValueError): pass
last = max(y for h in H.values() for y in h); print('last year', last, 'areas', len(H)); assert last == 2025, 'update the year in app.js too'
rate = lambda h, n: round(((h[last]/h[last-n])**(1/n)-1)*100, 1) if h.get(last) and h.get(last-n) else None
R = {z: [rate(h, 10), rate(h, 20)] for z, h in H.items()}
none = n = 0
for f in sorted(glob.glob(sys.argv[2] + '/*.json')):
    rs = json.load(open(f))
    for r in rs: r[12:] = R.get(r[0][:3], [None, None]); n += 1; none += r[12] is None
    open(f, 'w').write('[\n' + ',\n'.join(json.dumps(r, separators=(',', ':'), ensure_ascii=False) for r in rs) + '\n]')
for i in (0, 1):
    a = sorted(t[i] for t in R.values() if t[i] is not None); print((10, 20)[i], 'years: median', S.median(a), 'range', a[0], a[-1])
print(n, 'zips,', none, 'without a figure')
