import os
"""Top-down debug plot of wires.json over the roads: plot_wires.py x0 z0 x1 z1 out.png [size]"""
import json, sys
from PIL import Image, ImageDraw
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..')) + '/'
w = json.load(open(R + 'public/data/traffic/wires.json'))
roads = json.load(open(R + 'public/data/roads/roads.json'))
osm = json.load(open(R + 'data-raw/osm/osm.json'))['elements']
tw = {e['id'] for e in osm if e['type'] == 'way' and e.get('tags', {}).get('trolley_wire') == 'yes'}
x0, z0, x1, z1 = [float(v) for v in sys.argv[1:5]]
S = int(sys.argv[6]) if len(sys.argv) > 6 else 1600
k = S / max(x1 - x0, z1 - z0)
img = Image.new('RGB', (int((x1 - x0) * k), int((z1 - z0) * k)), 'white')
d = ImageDraw.Draw(img)
P = lambda x, z: ((x - x0) * k, (z - z0) * k)
for r in roads['ways']:
    p = r['pts']
    pts = [P(p[i], p[i + 1]) for i in range(0, len(p), 2)]
    if len(pts) > 1:
        d.line(pts, fill=(250, 170, 210) if r['id'] in tw else (205, 205, 205), width=max(1, int(r['width'] * k)) if k > 1 else (3 if r['id'] in tw else 1))
for s in w['spans']:
    d.line([P(s[i], s[i + 1]) for i in range(0, len(s), 3)], fill=(60, 90, 255), width=1)
for a in w['arms']:
    d.line([P(a[i], a[i + 1]) for i in range(0, len(a), 3)], fill=(255, 150, 0), width=2)
for run in w['pairs']:
    d.line([P(run[i], run[i + 1]) for i in range(0, len(run), 3)], fill=(0, 0, 0), width=1)
p = w['poles']
for i in range(0, len(p), 4):
    x, z = P(p[i], p[i + 1])
    d.ellipse([x - 2, z - 2, x + 2, z + 2], fill=(0, 150, 0))
img.save(sys.argv[5])
