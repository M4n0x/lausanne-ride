"""Debug a robot spot: .venv/bin/python reports/bridges-fix/spot.py x z [radius] — nearby ways (heights),
structures (gaps), approach decks."""
import sys, json, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', '..', 'pipeline', 'roads'))
from common import Heightfield
from shapely.geometry import LineString, Point
hf = Heightfield()
x, z = float(sys.argv[1]), float(sys.argv[2])
r = float(sys.argv[3]) if len(sys.argv) > 3 else 8
R = json.load(open('public/data/roads/roads.json'))
B = json.load(open('public/data/roads/bridges.json'))
P = Point(x, z)
print('terrain at spot %.2f' % hf.h(x, z))
for w in R['ways']:
    p = w['pts']
    pts = [(p[i], p[i + 1]) for i in range(0, len(p), 2)]
    if len(pts) < 2 or LineString(pts).distance(P) > r:
        continue
    ys = w.get('ys')
    print(w['id'], w['kind'], w.get('name'), 'BRIDGE' if w['bridge'] else '', 'TUNNEL' if w['tunnel'] else '', 'w=%s' % w['width'], 'd=%.1f' % LineString(pts).distance(P))
    for k, (a, b) in enumerate(pts):
        if Point(a, b).distance(P) < r * 3:
            print('    n%d %s (%.1f, %.1f) ter=%.2f%s' % (k, w['nodes'][k], a, b, hf.h(a, b), ' ys=%.2f' % ys[k] if ys else ''))
for s in B['structures']:
    st = s['stations']
    pts = [(st[i], st[i + 1]) for i in range(0, len(st), 5)]
    if LineString(pts).distance(P) < r + 10:
        print('STRUCT', s['id'], s['name'], s['style'], 'gaps', s.get('gaps'), 'piers', [(p['x'], p['z'], p['u0'], p['u1']) for p in s['piers'] if Point(p['x'], p['z']).distance(P) < r + 10])
for d in B['decks']:
    if d['id'].startswith('approach'):
        if LineString([(q[0], q[1]) for q in d['pts']]).distance(P) < r:
            print('APPROACH', d['id'], d['pts'], d['width'])
