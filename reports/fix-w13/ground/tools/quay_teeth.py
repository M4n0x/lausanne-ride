"""Quay slab teeth: per quay segment, (max ground under the slab) - (mean ground across it), as quays.js
samples them. usage: quay_teeth.py [heights.npy]"""
import gzip, json, os, sys
import numpy as np
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'pipeline/terrain'))
from condition_corridors import Grid
m = json.load(open(os.path.join(ROOT, 'public/data/terrain/meta.json')))
if len(sys.argv) > 1:
    H = np.load(sys.argv[1]).astype(float)
else:
    H = m['offset'] + np.fromfile(os.path.join(ROOT, 'public/data/terrain/height.bin'), '<u2').reshape(m['rows'], m['cols']) * m['scale']
g = Grid(m, H); lake = m['lakeLevel']
q = np.frombuffer(gzip.decompress(open(os.path.join(ROOT, 'public/data/water/quays.bin.gz'), 'rb').read()), '<i2').reshape(-1, 5).astype(float)
x0, z0, x1, z1 = (q[:, k] * 0.05 for k in range(4))
L = np.hypot(x1 - x0, z1 - z0) + 1e-9
nx, nz = -(z1 - z0) / L, (x1 - x0) / L
mean = np.zeros(len(q)); mx = np.full(len(q), -1e9)
for t in (0.0, 0.5, 1.0):
    px, pz = x0 + (x1 - x0) * t, z0 + (z1 - z0) * t
    mean += sum(g.height(px + nx * d, pz + nz * d) for d in (0.5, 1.0, 1.6)) / 9
    for d in np.linspace(-0.08, 1.7, 7):
        mx = np.maximum(mx, g.height(px + nx * d, pz + nz * d))
r = mx - mean
print(f'segments {len(q)}; floor-mean > 0.15: {int((r > 0.15).sum())}, > 0.3: {int((r > 0.3).sum())}, > 0.6: {int((r > 0.6).sum())}, > 0.9: {int((r > 0.9).sum())}; p95 {np.percentile(r, 95):.2f} max {r.max():.2f}')
for name, (cx, cz) in {'nautique': (-835, 924), 'osches': (-560, 960), 'cgn': (-300, 840), 'beau-rivage tip': (-350, 837)}.items():
    k = np.hypot((x0 + x1) / 2 - cx, (z0 + z1) / 2 - cz) < 40
    if k.any():
        print(f'  {name:16} n={int(k.sum())} >0.15: {int((r[k] > 0.15).sum())} >0.3: {int((r[k] > 0.3).sum())} max {r[k].max():.2f}')
