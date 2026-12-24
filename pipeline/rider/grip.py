"""Step 2: how the right hand holds the handlebar: joint angles solved against the bar (README.md).

  .venv/bin/python pipeline/rider/grip.py <work dir>

Grip frame: origin = middle of the grip, X = outwards along the bar, Y = towards the wrist, Z = X x Y (away from the palm).
Each finger closes joint by joint until its skin touches the leather; the thumb goes round the other way, under the bar.
Out: <work>/rider.grip.json: wrist position and rotation in the grip frame, and per pose the 15 finger rotations relative
to the bone before (quaternions xyzw, axes of the A-pose). The left hand is the mirror image.
"""
import json
import sys

import numpy as np
from scipy.optimize import least_squares
from scipy.spatial.transform import Rotation as Rot

WORK = sys.argv[1]
R_BAR = 0.0165
z = np.load(f'{WORK}/rider.mesh.npz')
BONES = [str(b) for b in z['bones']]
J = {b: z['joints'][i] for i, b in enumerate(BONES)}
F = [[f'R Finger{f}{j}' for j in ('', '1', '2')] for f in range(5)]
HAND = ['R Hand', 'R ForeTwist'] + sum(F, [])
w = z['weight'][:, [BONES.index(b) for b in HAND]]
sel = w[:, [0] + list(range(2, 17))].sum(1) > 0.35
# contact points: vertices, edge middles and face centres of the hand
tri = z['tri'][sel[z['tri']].all(1)]
A, W = z['pos'], w / np.maximum(w.sum(1, keepdims=True), 1e-6)
bary = np.array([[1, 0, 0], [0, 1, 0], [0, 0, 1], [.5, .5, 0], [0, .5, .5], [.5, 0, .5], [1 / 3, 1 / 3, 1 / 3]])
P = np.einsum('kb,tbi->tki', bary, A[tri]).reshape(-1, 3)
PW = np.einsum('kb,tbi->tki', bary, W[tri]).reshape(-1, len(HAND))
owner = PW.argmax(1)

unit = lambda v: v / np.linalg.norm(v)
wrist = J['R Hand']
mcp = [J[F[f][0]] for f in range(1, 5)]
kx = unit(mcp[3] - mcp[0])                      # index -> little finger = outwards
ky = wrist - np.mean(mcp, 0); ky = unit(ky - kx * (ky @ kx))
kz = np.cross(kx, ky)
AXES = np.stack([kx, ky, kz])                   # A-pose -> hand frame (rows)
curl = unit(J['R Finger22'] - J['R Finger21']) - unit(J['R Finger21'] - J['R Finger2'])
print('hand frame: curl towards +z', round(float(AXES[2] @ curl), 3), 'knuckle width', round(float(np.linalg.norm(mcp[3] - mcp[0])), 4), 'palm', round(float(np.linalg.norm(wrist - mcp[1])), 4))
if AXES[2] @ curl < 0:
    raise SystemExit('palm side is wrong')
H = {b: AXES @ (J[b] - wrist) for b in HAND if b != 'R ForeTwist'}
Q = (P - wrist) @ AXES.T
tips = {}
for f in range(5):
    m = owner == HAND.index(F[f][2])
    d = unit(H[F[f][2]] - H[F[f][1]])
    tips[f] = H[F[f][2]] + d * ((Q[m] - H[F[f][2]]) @ d).max()


def flex_axis(f):
    """Axis of a finger's hinges in the hand frame: across the finger, positive = closing."""
    d = unit(tips[f] - H[F[f][0]])
    return unit(np.cross(d, unit(np.array([0, 0, 1]) - d * d[2]))) if f else None


def pose(ang, place):
    """ang: {bone: Rotation relative to the parent}; place = (Rotation, position) of the hand in the grip frame -> skinned points, joints, world rotations."""
    R, p = {'R Hand': place[0]}, {'R Hand': place[1]}
    for f in range(5):
        par = 'R Hand'
        for b in F[f]:
            p[b] = p[par] + R[par].apply(H[b] - H[par])
            R[b] = R[par] * ang.get(b, Rot.identity())
            par = b
    out = np.zeros_like(Q)
    for i, b in enumerate(HAND):
        k = PW[:, i]
        m = k > 0
        bb = 'R Hand' if b == 'R ForeTwist' else b
        out[m] += k[m, None] * (R[bb].apply(Q[m] - H[bb]) + p[bb])
    tip = {f: p[F[f][2]] + R[F[f][2]].apply(tips[f] - H[F[f][2]]) for f in range(5)}
    return out, p, R, tip


def bar(X):
    return np.hypot(X[:, 1], X[:, 2]) - R_BAR


def seg(X, L):
    """Distance to a polyline L."""
    d = np.full(len(X), 9.0)
    for a, b in zip(L[:-1], L[1:]):
        t = np.clip(((X - a) @ (b - a)) / ((b - a) @ (b - a)), 0, 1)
        d = np.minimum(d, np.linalg.norm(X - a - t[:, None] * (b - a), axis=1))
    return d


# ---- the palm: turned a little so that the bar runs from the root of the index finger to the heel of the hand
YAW, SHIFT, ALONG = np.radians(6), 0.009, -0.001
Rh = Rot.from_euler('z', YAW)
palm = owner == 0


def placed(dz):
    c = Rh.apply(np.mean([H[F[f][0]] for f in range(1, 5)], 0))
    return Rh, np.array([ALONG - c[0], -SHIFT - c[1], dz])


lo, hi = -0.08, 0.0  # z grows away from the back of the hand: lower the bar until the palm gives by 1.5 mm
for _ in range(30):
    m = (lo + hi) / 2
    X = pose({}, placed(m))[0][palm]
    near = np.abs(X[:, 0]) < 0.055
    if bar(X[near]).min() > -0.0015:
        lo = m
    else:
        hi = m
PLACE = placed(lo)
print('wrist in the grip frame', PLACE[1].round(4), 'yaw', np.degrees(YAW).round(1))


def close(f, limits, start=None, gap=-0.0008, blade=None):
    """Finger f: turn each hinge until the skin of its own and later bones touches."""
    ax = flex_axis(f)
    th = list(start or [0, 0, 0])
    idx = [HAND.index(b) for b in F[f]]
    for j in range(3):
        m = np.isin(owner, idx[j:j + 1]) if j < 2 else owner == idx[2]
        best = th[j]
        for deg in np.arange(np.degrees(th[j]), limits[j] + 0.1, 1.0):
            t = th[:]; t[j] = np.radians(deg)
            X = pose({b: Rot.from_rotvec(ax * a) for b, a in zip(F[f], t)}, PLACE)[0]
            if bar(X[m]).min() < gap:
                break
            best = np.radians(deg)
        th[j] = best
    return th


SPREAD = {1: 3, 2: 0, 3: -2, 4: -5}  # degrees, fingers lie beside each other on the bar
grip, angs = {}, {}
for f in range(1, 5):
    th = close(f, (75, 100, 70))
    angs[f] = th
    ax = flex_axis(f)
    for b, a in zip(F[f], th):
        grip[b] = Rot.from_rotvec(ax * a)
    print(f'finger {f}: ', [int(round(np.degrees(a))) for a in th])


# ---- thumb: root turns freely within reason, two hinges; the pad lies under the bar beside the index finger
def thumb(x):
    r = Rot.from_rotvec(x[:3])
    d1, d2 = unit(H[F[0][1]] - H[F[0][0]]), unit(H[F[0][2]] - H[F[0][1]])
    hinge = unit(np.cross(d1, d2)) if np.linalg.norm(np.cross(d1, d2)) > 0.05 else unit(np.cross(d1, [0, 0, 1]))
    return {F[0][0]: r, F[0][1]: Rot.from_rotvec(hinge * x[3]), F[0][2]: Rot.from_rotvec(hinge * x[4])}


own_t = [owner == HAND.index(b) for b in F[0]]


def thumb_cost(x, target):
    X, p, R, tip = pose({**grip, **thumb(x)}, PLACE)
    e = [(tip[0] - target) * 40]
    for k, m in enumerate(own_t):
        d = bar(X[m])
        e.append([max(0, -0.0005 - d.min()) * 900, (max(0, d.min() - 0.001) * 60) if k else 0])
        # not through the index finger
        other = X[np.isin(owner, [HAND.index(b) for b in F[1]])]
        g = np.linalg.norm(X[m][::3, None] - other[None, ::3], axis=2).min()
        e.append([max(0, 0.003 - g) * 300])
    e.append(np.array(x[:3]) * 0.10); e.append([max(0, -x[3]) * 2, max(0, x[3] - 0.9) * 2, max(0, -x[4] - 0.2) * 2, max(0, x[4] - 1.1) * 2])
    return np.concatenate([np.ravel(v) for v in e])


print('thumb root', PLACE[0].apply(H[F[0][0]]) + PLACE[1], 'index root', PLACE[0].apply(H[F[1][0]]) + PLACE[1])
best = None
for tx in (-0.052, -0.044, -0.036):
    for seed in ([0, 0, 0, .3, .3], [0.5, 0, 0, .3, .3], [0, 0.6, 0, .3, .3], [0, 0, 0.5, .3, .3], [0, -0.6, 0, .3, .3], [-.5, 0, 0, .3, .3]):
        r = least_squares(thumb_cost, seed, args=(np.array([tx, -0.012, R_BAR + 0.010]),), diff_step=1e-3, max_nfev=60)
        if best is None or r.cost < best[0]:
            best = (r.cost, r.x, tx)
print('thumb', round(best[0], 4), np.degrees(best[1]).round(0), 'x', best[2])
grip.update(thumb(best[1]))
X, p, R, tip = pose(grip, PLACE)
for i, b in enumerate(HAND):
    if b != 'R ForeTwist':
        print(f'  {b:12s} nearest to the leather {bar(X[owner == i]).min() * 1000:6.1f} mm')
print('thumb tip', tip[0].round(4), 'index tip', tip[1].round(4))

# ---- open hand for the saddle (pushing the bike), a start for reach.py: fingers slightly bent, thumb beside them
open_ = {}
for f in range(1, 5):
    ax = flex_axis(f)
    for b, a in zip(F[f], (0.45, 0.45, 0.3)):
        open_[b] = Rot.from_rotvec(ax * a)
for b, r in thumb(best[1] * np.array([0.35, 0.35, 0.35, 0.6, 0.5])).items():
    open_[b] = r


def local(p):  # rotations relative to the parent, expressed in A-pose axes
    A3 = Rot.from_matrix(AXES)
    return [[round(float(c), 5) for c in (A3.inv() * p[b] * A3).as_quat()] for f in F for b in f]


place = PLACE[0] * Rot.from_matrix(AXES)
json.dump(dict(fingers=[b[2:] for f in F for b in f], wrist=PLACE[1].round(5).tolist(), hand=place.as_quat().round(5).tolist(),
               poses=dict(grip=local(grip), open=local(open_))),
          open(f'{WORK}/rider.grip.json', 'w'))
