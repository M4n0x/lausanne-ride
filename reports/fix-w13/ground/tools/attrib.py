"""Attribute robot ledge clusters to corridor stages: max rise over 1 m along the way (centre and +-1 m)
in each stage snapshot (CC_SNAP dir). usage: attrib.py stuck.json snapdir [--all]"""
import json, sys, os, glob
import numpy as np
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'pipeline', 'terrain'))
from condition_corridors import Grid
meta = json.load(open(os.path.join(ROOT, 'public/data/terrain/meta.json')))
roads = {w['id']: w for w in json.load(open(os.path.join(ROOT, 'public/data/roads/roads.json')))['ways']}
st = json.load(open(sys.argv[1]))
snaps = sorted(f for f in glob.glob(os.path.join(sys.argv[2], '*.npy')) if os.path.basename(f)[0].isdigit())
names = [os.path.basename(s)[:-4] for s in snaps]
Hs = [np.load(s).astype(np.float64) for s in snaps]
cur = meta['offset'] + np.fromfile(os.path.join(ROOT, 'public/data/terrain/height.bin'), '<u2').reshape(meta['rows'], meta['cols']) * meta['scale']
names.append('LIVE'); Hs.append(cur)
grids = [Grid(meta, H) for H in Hs]

def metric(g, x, z, nx, nz):
    best = 0
    for o in (-1.0, 0.0, 1.0):
        y = g.height(x + o * nx, z + o * nz)
        d = y[4:] - y[:-4]  # 1 m window at 0.25 m
        best = max(best, np.abs(d).max())
    return best

out = []
for c in st['clusters']:
    if not c.get('actionable') or c['cat'] not in ('ledge', 'water'):
        continue
    if c['cat'] == 'water':
        out.append((c, None)); continue
    w = roads.get(c['ways'][0]['id'])
    if w is None:
        continue
    P = np.asarray(w['pts'], float).reshape(-1, 2)
    seg = np.hypot(*np.diff(P, axis=0).T); s = np.r_[0, np.cumsum(seg)]
    ss = np.arange(0, s[-1], 0.25)
    x = np.interp(ss, s, P[:, 0]); z = np.interp(ss, s, P[:, 1])
    k = int(np.argmin(np.hypot(x - c['x'], z - c['z'])))
    a, b = max(0, k - 32), min(len(ss), k + 33)
    x, z = x[a:b], z[a:b]
    tx, tz = np.gradient(x), np.gradient(z); tl = np.hypot(tx, tz) + 1e-9
    nx, nz = -tz / tl, tx / tl
    vals = [metric(g, x, z, nx, nz) for g in grids]
    out.append((c, vals))

print('stages:', ' '.join(n[:5] for n in names))
for c, vals in out:
    head = f"{c['cat'][:5]} {c['owner'][:4]} ({c['x']:.0f},{c['z']:.0f}) {c['ways'][0]['id']}:{c['ways'][0]['kind'][:6]} h{c['blocker'].get('height')}"
    if vals is None:
        print(head); continue
    # first stage where the metric exceeds 0.6 and stays
    jump = [names[i] for i in range(1, len(vals)) if vals[i] - vals[i - 1] > 0.25]
    print(f"{head:60} {' '.join(f'{v:4.1f}' for v in vals)}  jumps:{','.join(jump)}")
