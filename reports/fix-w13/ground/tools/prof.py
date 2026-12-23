"""Profile along a way in a snapshot: prof.py snapdir stage wayid [x z r]"""
import json, numpy as np, sys, os
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'pipeline/terrain'))
from condition_corridors import Grid
m = json.load(open(os.path.join(ROOT, 'public/data/terrain/meta.json')))
H = np.load(os.path.join(sys.argv[1], sys.argv[2] + '.npy')).astype(float); g = Grid(m, H)
H0 = np.load(os.path.join(sys.argv[1], '00-H0.npy')).astype(float); g0 = Grid(m, H0)
R = np.load(os.path.join(sys.argv[1], 'riding.npy'))
w = next(w for w in json.load(open(os.path.join(ROOT, 'public/data/roads/roads.json')))['ways'] if w['id'] == int(sys.argv[3]))
print(w['id'], w['kind'], w.get('name'), 'width', w.get('width'), 'layer', w.get('layer'), {k: w[k] for k in ('bridge', 'tunnel', 'indoor', 'area') if w.get(k)})
P = np.asarray(w['pts'], float).reshape(-1, 2)
s = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]
ss = np.arange(0, s[-1], 0.5); x = np.interp(ss, s, P[:, 0]); z = np.interp(ss, s, P[:, 1])
if len(sys.argv) > 4:
    cx, cz, r = float(sys.argv[4]), float(sys.argv[5]), float(sys.argv[6]) if len(sys.argv) > 6 else 10
    k = np.hypot(x - cx, z - cz) <= r; ss, x, z = ss[k], x[k], z[k]
tx, tz = np.gradient(x), np.gradient(z); tl = np.hypot(tx, tz) + 1e-9; nx, nz = -tz / tl, tx / tl
for a, b, c, sv in zip(x, z, range(len(x)), ss):
    j = int(round((b - m['z0']) / 2)); i = int(round((a - m['x0']) / 2))
    print(f's{sv:6.1f} ({a:7.1f},{b:7.1f}) H0 {float(g0.height(a, b)):6.1f} | ' + ' '.join(f'{float(g.height(a + o * nx[c], b + o * nz[c])):6.1f}' for o in (-1, 0, 1)) + (' R' if R[j, i] else ''))
