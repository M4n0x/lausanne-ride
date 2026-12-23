"""Print a heightfield window from two snapshots: win.py snapdir stageA stageB x z [r]"""
import sys, os, json, numpy as np
d, a, b, x, z = sys.argv[1], sys.argv[2], sys.argv[3], float(sys.argv[4]), float(sys.argv[5])
r = int(sys.argv[6]) if len(sys.argv) > 6 else 5
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..', '..'))
m = json.load(open(os.path.join(ROOT, 'public/data/terrain/meta.json')))
A = np.load(os.path.join(d, a + '.npy')); B = np.load(os.path.join(d, b + '.npy'))
R = np.load(os.path.join(d, 'riding.npy')) if os.path.exists(os.path.join(d, 'riding.npy')) else None
i = int(round((x - m['x0']) / 2)); j = int(round((z - m['z0']) / 2))
print('cols x:', ' '.join(f'{m["x0"] + 2 * ii:7.0f}' for ii in range(i - r, i + r + 1)))
for jj in range(j - r, j + r + 1):
    row = []
    for ii in range(i - r, i + r + 1):
        f = '*' if R is not None and R[jj, ii] else ' '
        dv = B[jj, ii] - A[jj, ii]
        row.append(f'{B[jj, ii]:6.1f}{f}{" " if abs(dv) < 0.05 else ("+" if dv > 0 else "-")}')
    print(f'z{m["z0"] + 2 * jj:6.0f} ' + ' '.join(row))
