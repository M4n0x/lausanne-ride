"""ASCII map of one building (buildings-fix agent):
BLD_CACHE=1 .venv/bin/python -I reports/buildings-fix/asciimap.py <bi> [step] [cx cz half]
' ' outside fp, '.' inside fp with no roof above, 'r' roof < ground+1, 'R' roof above, 'E' floor > ground+2.4,
'*' marks the optional centre point."""
import os
import sys

import numpy as np
import shapely

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'pipeline', 'buildings'))
import build as B  # noqa: E402


def surf(T, Q, mode):
    out = np.full(len(Q), np.nan)
    if T is None or not len(T):
        return out
    nn = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0])
    H = T[np.abs(nn[:, 1]) > 0.05 * np.maximum(np.linalg.norm(nn, axis=1), 1e-9)]
    x0, z0 = H[:, 0, 0], H[:, 0, 2]
    e1x, e1z = H[:, 1, 0] - x0, H[:, 1, 2] - z0
    e2x, e2z = H[:, 2, 0] - x0, H[:, 2, 2] - z0
    det = e1x * e2z - e2x * e1z
    for qi, (qx, qz) in enumerate(Q):
        px, pz = qx - x0, qz - z0
        u = (px * e2z - e2x * pz) / det
        v = (e1x * pz - px * e1z) / det
        m = (u >= -1e-6) & (v >= -1e-6) & (u + v <= 1 + 1e-6)
        if m.any():
            y = H[m, 0, 1] + u[m] * (H[m, 1, 1] - H[m, 0, 1]) + v[m] * (H[m, 2, 1] - H[m, 0, 1])
            out[qi] = y.max() if mode == 'max' else y.min()
    return out


if __name__ == '__main__':
    terrain = B.Terrain()
    S = B.prepare_cached(terrain)
    b = S['all_b'][int(sys.argv[1])]
    step = float(sys.argv[2]) if len(sys.argv) > 2 else 2.0
    fp = b['fp']
    x0, z0, x1, z1 = fp.bounds
    ctr = None
    if len(sys.argv) > 5:
        cx, cz, h = map(float, sys.argv[3:6])
        x0, z0, x1, z1 = cx - h, cz - h, cx + h, cz + h
        ctr = (cx, cz)
    xs = np.arange(x0, x1 + step, step)
    zs = np.arange(z0, z1 + step, step)
    GX, GZ = np.meshgrid(xs, zs)
    Q = np.column_stack([GX.ravel(), GZ.ravel()])
    g = terrain.height(Q[:, 0], Q[:, 1])
    R = np.concatenate([rT for (_, rT, _) in b['roofs']]) if b['roofs'] else None
    r = surf(R, Q, 'max') - g
    f = surf(b['floor'], Q, 'min') - g
    ins = shapely.contains_xy(fp, Q[:, 0], Q[:, 1])
    ch = np.full(len(Q), ' ')
    ch[ins] = 'R'
    ch[ins & np.isnan(r)] = '.'
    ch[ins & (r < 1)] = 'r'
    ch[ins & (f > 2.4)] = 'E'
    ch[~ins & ~np.isnan(r)] = ','
    if ctr:
        k = np.argmin((Q[:, 0] - ctr[0]) ** 2 + (Q[:, 1] - ctr[1]) ** 2)
        ch[k] = '*'
    ch = ch.reshape(GX.shape)
    print(f'x {x0:.0f}..{x1:.0f} z {z0:.0f}..{z1:.0f} step {step}')
    for row in ch:
        print(''.join(row))
