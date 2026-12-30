"""Adds the four nearest zip codes (by centre point) to every row of the site's zip files.
Usage: python3 -I near.py <Census gazetteer zcta txt> <site/zips folder>. Run again after rebuilding the zip files."""
import sys, json, glob, math, collections
rows = [l.rstrip('\n').split('|') for l in open(sys.argv[1])]
h = [c.strip() for c in rows[0]]; la, lo = h.index('INTPTLAT'), h.index('INTPTLONG')
P = {r[0]: (math.radians(float(r[la])), math.radians(float(r[lo]))) for r in rows[1:]}
files = {f: json.load(open(f)) for f in sorted(glob.glob(sys.argv[2] + '/*.json'))}
have = [r[0] for rs in files.values() for r in rs]
def miles(a, b):
    x = math.sin((a[0]-b[0])/2)**2 + math.cos(a[0])*math.cos(b[0])*math.sin((a[1]-b[1])/2)**2
    return 7918 * math.asin(math.sqrt(x))
cell = lambda p: (int(math.degrees(p[0]) // .5), int(math.degrees(p[1]) // .5))
G = collections.defaultdict(list)
for z in have:
    if z in P: G[cell(P[z])].append(z)
def near(z):
    if z not in P: return []
    c = cell(P[z]); found = []
    for ring in range(1, 9):   # each ring is at least 0.5 degrees of latitude, less in longitude further north
        found = sorted((miles(P[z], P[o]), o) for i in range(-ring, ring+1) for j in range(-2*ring, 2*ring+1) for o in G.get((c[0]+i, c[1]+j), []) if o != z)
        if len(found) >= 4 and found[3][0] < ring * 25: break
    return [(d, o) for d, o in found[:4] if d <= 60]
none, far = 0, []
for f, rs in files.items():
    for r in rs:
        n = near(r[0]); none += not n
        if n: far.append(n[0][0])
        r[11:] = [' '.join(o for _, o in n)]
    open(f, 'w').write('[\n' + ',\n'.join(json.dumps(r, separators=(',', ':'), ensure_ascii=False) for r in rs) + '\n]')
far.sort(); print(len(have), 'zips;', none, 'without a neighbour within 60 miles; median distance %.1f, 99th percentile %.1f miles' % (far[len(far)//2], far[len(far)*99//100]))
