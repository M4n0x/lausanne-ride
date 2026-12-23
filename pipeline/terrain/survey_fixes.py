"""Corrections of the height survey itself, applied to the raw grid (height.orig.bin) before anything else reads it.

swissALTI3D is bare earth, but in a few places what it calls ground is not: the building pit of a museum that has stood
for years, a shaft under what is a playground today, or a footbridge and a house taken for a hill. Every step built on the raw grid (corridors, banks, walls) then
makes cliffs and trenches of it. Inside `poly` the ground is laid anew as a smooth membrane from the good ground around
it: cells just outside the polygon whose height is within [lo, hi]; other cells outside do not pull.
"""
import numpy as np
from scipy import ndimage, sparse
from scipy.sparse.linalg import spsolve
import shapely
from shapely.geometry import Polygon

FIXES = [
    # Plateforme 10: the survey was flown while mudac / Photo Elysée was a 12 m deep pit. Since 2022 an asphalt forecourt
    # (447.1-447.4 m) and lawns up to the street behind lie there (aerial photo).
    dict(name='plateforme-10', lo=444.5, hi=456.5,
         poly=[(-837, -486), (-817, -478.5), (-800, -473.5), (-784, -466), (-770, -463), (-764, -460.5), (-753, -461),
               (-751, -484), (-744, -487), (-737, -493), (-738, -503), (-745, -510), (-757, -520), (-770, -531),
               (-790, -540), (-815, -542), (-836, -538)],
         # the forecourt itself is level
         flat=[dict(y=447.3, poly=[(-826, -484), (-800, -476), (-778, -470), (-770, -496), (-746, -489), (-749, -462), (-826, -462)])]),
    # Ruelle du Grand-Pont: the footbridge along the building beside the Grand-Pont (492.4 m) and the building itself stand in
    # the survey as a hill over Place des Pionnières (480.7 m). The ground under them runs on from the lane and the square.
    dict(name='ruelle-du-grand-pont', lo=478.0, hi=487.6,
         poly=[(-212.2, -776.5), (-197.8, -776.5), (-199.8, -765), (-203.6, -757.5), (-206.2, -749), (-209.8, -741),
               (-213.5, -734), (-219, -727.5), (-231, -727.5), (-231, -757), (-222, -764), (-212.2, -764.2)]),
    # Place de la Louve: the south corner of the square is 1.5-2.5 m too low (survey filled in under the big tree)
    dict(name='place-de-la-louve', lo=485.6, hi=489.0,
         poly=[(-111.5, -826.5), (-96, -826.5), (-94.8, -818.6), (-107.6, -813.6), (-111.5, -817)]),
    # Playground west of Chauderon: a 23 m deep shaft (470 m) in the middle of the level square (492.7 m, aerial photo)
    dict(name='playground-shaft', lo=492.0, hi=493.7,
         poly=[(-922, -1113.8), (-922, -1126), (-918, -1126), (-916, -1127.9), (-916, -1134), (-910, -1134), (-906, -1131.6),
               (-904, -1129.6), (-902, -1127.6), (-902, -1122.5), (-904, -1121.9), (-906, -1120), (-908, -1114)]),
    # Plateforme 10, foot of Avenue Louis-Ruchonnet: the rest of the building pit (441.6 m), level with the forecourt today
    dict(name='plateforme-10-east', lo=446.3, hi=447.8,
         poly=[(-728, -496), (-724, -500.2), (-715.9, -500.2), (-714, -498.1), (-712, -496.1), (-709.9, -494.1), (-706, -492.1),
               (-704, -490.1), (-700, -490.1), (-700, -484), (-704, -484), (-704, -482.2), (-712, -482.2), (-714, -484.2),
               (-716, -486.2), (-718, -487.8), (-720.2, -489.8), (-723, -492.2), (-724.2, -494.2), (-728, -494.5)]),
    # Three cellar pits that reach out from under a building into the pavement or lawn beside it
    dict(name='cellar-259--263', lo=472.3, hi=474.6,
         poly=[(250, -264), (252, -266), (254, -270), (256, -274), (258, -274), (264, -272), (266, -270), (266, -254), (260, -254),
               (256, -256), (250, -258)]),
    dict(name='cellar-122--280', lo=462.7, hi=465.2,
         poly=[(116, -288), (120, -288), (124, -286), (126, -282), (126, -274), (124, -272), (120, -272), (120, -276), (118, -276),
               (118, -284), (116, -284)]),
    dict(name='mon-repos-pool', lo=511.9, hi=514.0,
         poly=[(526, -628), (532, -628), (534, -620), (534, -614), (536, -612), (538, -607), (538, -602), (532, -602), (532, -608),
               (530, -610), (530, -614), (528, -616), (528, -624), (526, -624)]),
]


def apply(H, meta, log=print):
    """Return a corrected copy of the raw heights H (m, [rows, cols])."""
    H = H.copy()
    x0, z0, res = meta['x0'], meta['z0'], meta['res']
    rows, cols = H.shape
    for f in FIXES:
        pg = Polygon(f['poly'])
        bx = pg.bounds
        i0, i1 = int((bx[0] - x0) // res) - 2, int((bx[2] - x0) // res) + 3
        j0, j1 = int((bx[1] - z0) // res) - 2, int((bx[3] - z0) // res) + 3
        i0, j0, i1, j1 = max(i0, 0), max(j0, 0), min(i1, cols - 1), min(j1, rows - 1)
        X, Z = np.meshgrid(x0 + res * np.arange(i0, i1 + 1), z0 + res * np.arange(j0, j1 + 1))
        sub = H[j0:j1 + 1, i0:i1 + 1]
        inn = shapely.contains_xy(pg, X, Z)
        fixed = np.zeros_like(inn)
        val = sub.copy()
        for q in f.get('flat', []):
            m = shapely.contains_xy(Polygon(q['poly']), X, Z) & inn
            val[m], fixed[m] = q['y'], True
        rim = ndimage.binary_dilation(inn, structure=np.ones((3, 3), bool)) & ~inn & (sub >= f['lo']) & (sub <= f['hi'])
        free = inn & ~fixed
        idx = -np.ones(sub.shape, int)
        idx[free] = np.arange(free.sum())
        r, c, v, b, d = [], [], [], np.zeros(free.sum()), np.zeros(free.sum())
        known = fixed | rim
        for dj, di in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            J, I = np.nonzero(free)
            Jn, In = J + dj, I + di
            k = idx[J, I]
            kn = known[Jn, In]
            b[k[kn]] += val[Jn[kn], In[kn]]; d[k[kn]] += 1
            fr = free[Jn, In]
            r += k[fr].tolist(); c += idx[Jn[fr], In[fr]].tolist(); v += [-1.0] * int(fr.sum()); d[k[fr]] += 1
        A = sparse.csr_matrix((v + d.tolist(), (r + list(range(len(d))), c + list(range(len(d))))), shape=(len(d), len(d)))
        new = sub.copy()
        new[fixed] = val[fixed]
        new[free] = spsolve(A, b)
        log(f"survey fix {f['name']}: {int(inn.sum())} vertices, change {float((new - sub)[inn].min()):+.1f} to "
            f"{float((new - sub)[inn].max()):+.1f} m, now {float(new[inn].min()):.1f}-{float(new[inn].max()):.1f} m")
        H[j0:j1 + 1, i0:i1 + 1] = new
    return H
