"""Turns zip.json (made by zip.py and size.py) into the page's ten zip files. Usage: python3 site.py <zip.json> <output folder>
Then run near.py and past.py on the same folder."""
import sys, json, os, collections
out = collections.defaultdict(list)
for z, metro, value, growth, hud, census, tax, ins, note, hs, hsrc, rs, rsrc in json.load(open(sys.argv[1])):
    price = int(value * (1 + (growth or 0)) / 100 + 0.5) * 100
    rent = hud or census
    out[z[0]].append([z, metro, price, round(rent), 1 if hud else 0, tax, ins, note, hs, 1 if hsrc.startswith('metro') else 0, rs])
os.makedirs(sys.argv[2], exist_ok=True)
for d, rows in out.items():
    open(f'{sys.argv[2]}/{d}.json', 'w').write('[\n' + ',\n'.join(json.dumps(r, separators=(',', ':'), ensure_ascii=False) for r in rows) + '\n]')
print(sum(map(len, out.values())), 'zips')
