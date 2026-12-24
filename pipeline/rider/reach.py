"""The fingers' way to the brake lever and their hold on the saddle, solved on the finished skin (called by fit.py).

Keys of the brake: the closed grip; four steps over the blade; then the pads on the blade at 0, 25 … 100 % of its travel
(bind.mjs delivers the blade's own triangles). Between two keys the game turns every joint the short way round.
The gap between grip and blade is narrower than a middle finger is long: as people do, the whole hand rolls back round the
grip (ROLL, about the bar) while the fingers go over.
"""
import hashlib
import json
import os
from concurrent.futures import ProcessPoolExecutor
from heapq import heappop, heappush

import numpy as np
from scipy.optimize import least_squares
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation as Rot

R_BAR = 0.0165
CLEAR = 0.003                                   # m of air round the blade on the way
AT = [0, .08, .16, .24, .32, .4, .5958, .7, .8042, 1]   # brake signal at each key; from 0.4 on the blade moves (eased)
ROLL = np.radians([0, 18, 27, 27, 22, 11, 8, 6, 4, 3])
WAY = 5                                         # keys from the grip to the blade
unit = lambda v: v / np.linalg.norm(v)
mirror = lambda q: np.array([q[0], -q[1], -q[2], q[3]])


class Solid:
    """Signed distance to a closed surface: dense samples with their normals."""

    def __init__(self, tri, step=.0008):
        t = np.asarray(tri, float).reshape(-1, 3, 3)
        P, N = [], []
        for a, b, c in t:
            n = np.cross(b - a, c - a)
            if np.linalg.norm(n) < 1e-12:
                continue
            k = int(np.clip(np.ceil(max(np.linalg.norm(b - a), np.linalg.norm(c - b), np.linalg.norm(a - c)) / step), 1, 40))
            i, j = np.meshgrid(range(k + 1), range(k + 1)); s = i + j <= k
            u, v = i[s][:, None] / k, j[s][:, None] / k
            P.append(a + (b - a) * u + (c - a) * v); N.append(np.repeat(unit(n)[None], len(u), 0))
        self.p, self.n = np.concatenate(P), np.concatenate(N)
        self.tree = cKDTree(self.p)

    def __call__(self, x):
        d, i = self.tree.query(x)
        return d * np.where(((x - self.p[i]) * self.n[i]).sum(1) < 0, -1, 1)


class Hand:
    def __init__(self, b, side):
        self.s, self.k = side, 'LR'.index(side)
        B, g = b['bones'], b['rest']['grip']
        self.names = [f'{side} {f}' for f in g['fingers']]
        ix = [B.index(f'{side} Hand')] + [B.index(n) for n in self.names]
        self.J = b['J'][ix]
        w = b['W'][:, ix].copy()
        near = w[:, 1:].sum(1) > .3
        w[:, 0] += 1 - w.sum(1)
        self.w, self.v = w[near], b['pos'][near]
        self.owner = self.w.argmax(1)
        M = b['M'][ix]
        self.v0 = np.einsum('bji,vbj->vbi', M[:, :3, :3], self.v[:, None] - M[None, :, :3, 3])   # in each bone's own frame
        bar = np.array(b['bar'][self.k]).reshape(4, 4).T
        self.place = (bar[:3, :3].T @ M[0, :3, :3], bar[:3, :3].T @ (M[0, :3, 3] - bar[:3, 3]))  # hand in the grip frame
        self.grip = [np.array(q) for q in g['poses']['grip']]
        self.open = [np.array(q) for q in g['poses']['open']]
        self.axis = {f: unit(Rot.from_quat(self.grip[f * 3]).as_rotvec()) for f in range(1, 5)}
        self.angles = {f: [np.linalg.norm(Rot.from_quat(self.grip[f * 3 + j]).as_rotvec()) for j in range(3)] for f in range(1, 5)}

    def bones(self, f, x):
        """Finger f with hinge angles x[0..2] and sideways x[3] -> three quaternions, of the right hand."""
        a = self.axis[f]
        J = self.J * (1 if self.k else np.array([-1, 1, 1]))
        d = unit(J[f * 3 + 2] - J[f * 3 + 1])
        side = unit(np.cross(a, d))
        return [(Rot.from_rotvec(side * x[3]) * Rot.from_rotvec(a * x[0])).as_quat(), Rot.from_rotvec(a * x[1]).as_quat(), Rot.from_rotvec(a * x[2]).as_quat()]

    def skin(self, quats, place=None, only=None, thin=1):
        """quats: 15 rotations as stored (right hand); -> points in the frame of `place`, the bone each belongs to."""
        R0, p0 = place or self.place
        R, p = [R0], [p0]
        for i, q in enumerate(quats):
            par = 0 if i % 3 == 0 else i
            q = q if self.k else mirror(q)
            p.append(p[par] + R[par] @ (self.J[i + 1] - self.J[par]))
            R.append(R[par] @ Rot.from_quat(q).as_matrix())
        R, p = np.stack(R), np.stack(p)
        m = np.arange(len(self.owner)) if only is None else np.flatnonzero(np.isin(self.owner, only))
        m = m[::thin]
        X = np.einsum('vb,bij,vbj->vi', self.w[m], R, self.v0[m]) + self.w[m] @ p
        return X, self.owner[m], p


def brake(b, side, fingers):
    H = Hand(b, side)
    blades = [Solid(t) for t in b['blade'][side]]
    line = [s.p for s in blades]
    keys = {}
    for f in fingers:
        ids = [f * 3 + 1, f * 3 + 2, f * 3 + 3]

        def at(x, roll, thin=1):
            q = list(H.grip); q[f * 3:f * 3 + 3] = H.bones(f, x)
            c, s = np.cos(roll), np.sin(roll)
            m = np.array([[1, 0, 0], [0, c, -s], [0, s, c]])
            return H.skin(q, (m @ H.place[0], m @ H.place[1]), ids, thin)

        def hold(x, solid, near, roll, stay):
            X, o, p = at(x, roll)
            d, r = solid(X), np.hypot(X[:, 1], X[:, 2]) - R_BAR
            tip = X[o == ids[2]]
            c = tip.mean(0)
            q = solid.p[np.abs(solid.p[:, 0] - c[0]) < .004]
            q = q.mean(0) if len(q) else solid.p[solid.p[:, 0].argmax() if H.k else solid.p[:, 0].argmin()]
            return np.concatenate([[(d[o == ids[2]].min() + .0002) * 4000, max(0, .0002 - d[o == ids[1]].min()) * 4000, max(0, .001 - d[o == ids[0]].min()) * 900,
                    max(0, .0003 - r.min()) * 900, max(0, c[1] - (q[1] - .008)) * 150, (c[2] - (q[2] + .002)) * 25, x[3], max(0, abs(x[3]) - .1) * 20,
                    max(0, -x[1]) * 5, (x[2] - .5 * x[1]) * 2, max(0, .12 - x[2]) * 9, max(0, x[2] - 1.15) * 5, max(0, -x[0] - .5) * 5], (np.array(x) - near) * stay])
        holds, near = [], None
        for i in range(4, -1, -1):                       # from the full pull back to the first touch, each close to the one before
            best = None
            for seed in [near, near + [0, -.06, 0, 0], near + [-.06, 0, 0, 0]] if near is not None else [[.2, .7, .4, 0], [0, .9, .5, 0], [-.2, 1.0, .7, 0], [.4, .5, .4, 0]]:
                r = least_squares(hold, seed, args=(blades[i], np.array(near if near is not None else seed), ROLL[WAY + i], .05 if near is None else 2), diff_step=1e-3, max_nfev=80)
                if best is None or r.cost < best.cost:
                    best = r
            near = best.x
            gap = lambda t: blades[i](at(near + [0, t, 0, 0], ROLL[WAY + i])[0]).min()
            t = np.radians(np.arange(-8, 8.1, .5))       # the middle joint alone sets the last tenths of a millimetre
            near = near + [0, t[np.argmin([abs(gap(a) + .0002) + .0003 * abs(a) for a in t])], 0, 0]
            holds.insert(0, near)
        start = np.array(H.angles[f] + [0.])
        # last key before the blade: the index is lifted, the longer middle finger also stretched, about to close on it
        above = holds[0] + ([-.24, -.24, 0, 0] if f == 2 else [-.28, 0, 0, 0])
        to, n = (above, WAY - 1) if f == 2 else (holds[0], WAY)

        def way(z, full=False):
            K = np.vstack([start, z.reshape(WAY - 1, 4), holds[0]])
            out, low = [], []
            for u in np.linspace(0, WAY, 26)[1:-1]:
                i = min(WAY - 1, int(u)); x = K[i] * (1 - u + i) + K[i + 1] * (u - i)
                X, o, _ = at(x, ROLL[i] * (1 - u + i) + ROLL[i + 1] * (u - i), 1 if full else 3)
                d, r = blades[0](X).min(), (np.hypot(X[:, 1], X[:, 2]) - R_BAR).min()
                want = CLEAR + .0006 if u < WAY - .6 else (CLEAR + .0006) * (WAY - u) / .6
                out += [max(0, want - d) * 1200, max(0, -.0002 - r) * 700]; low.append((d, r, u))
            if full:
                return K, low
            s = np.diff(K, axis=0)
            return np.concatenate([out, (s * [.12, .12, .12, .5]).ravel(), (K[WAY - 1] - above) * (8 if f == 2 else 2.5), np.maximum(0, np.abs(K[1:WAY, 3]) - .1) * 12, np.maximum(0, -K[1:WAY, 1:3]).ravel() * 4, np.maximum(0, K[1:WAY, 1:3] - [1.85, 1.0]).ravel() * 20, np.maximum(0, -K[1:WAY, 0] - .8) * 4])
        # the seed: the shortest way through a grid of the three hinges that keeps clear of blade and grip
        # (phalanges as capsules against the blade's middle line: a thin blade hides how deep a finger is in it)
        turn = max(ROLL)
        X, o, p = at([0, 0, 0, 0], turn)
        J = [p[i] for i in ids]
        J.append(J[2] + unit(J[2] - J[1]) * (((X[o == ids[2]] - J[2]) @ unit(J[2] - J[1])).max() - .007))
        away = lambda P, a, b: np.linalg.norm(P - a - np.clip((P - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1)[:, None] * (b - a), axis=1)
        thick = [np.median(away(X[o == ids[i]], J[i], J[i + 1])) for i in range(3)]
        e = blades[0].p
        e = np.array([(q.max(0) + q.min(0)) / 2 for q in (e[np.abs(e[:, 0] - x) < .002] for x in np.arange(e[:, 0].min() + .002, e[:, 0].max(), .003))])
        A, B, C = np.radians(np.arange(-60, 71, 5)), np.radians(np.arange(0, 116, 5)), np.radians(np.arange(0, 81, 10))
        a, c, d = np.meshgrid(A, B, C, indexing='ij')
        P, w = [np.broadcast_to(J[0], a.shape + (3,))], 0
        for i, g in enumerate((a, c, d)):
            w = w - g                                   # closing = minus about the bar
            v = J[i + 1] - J[i]
            P.append(P[-1] + np.stack([np.full_like(w, v[0]), v[1] * np.cos(w) - v[2] * np.sin(w), v[1] * np.sin(w) + v[2] * np.cos(w)], -1))
        air = np.full(a.shape, 9.)
        for i in range(3):
            q, v = P[i][..., None, :], (P[i + 1] - P[i])[..., None, :]
            t = np.clip(((e - q) * v).sum(-1) / (v * v).sum(-1), 0, 1)
            air = np.minimum(air, np.linalg.norm(e - q - t[..., None] * v, axis=-1).min(-1) - thick[i] - .0036)
            for t in (.5, 1):
                m = P[i] + (P[i + 1] - P[i]) * t
                air = np.minimum(air, np.hypot(m[..., 1], m[..., 2]) - R_BAR - thick[i] + CLEAR) if i or t == 1 else air
        cell = lambda x: tuple(int(np.abs(g - v).argmin()) for g, v in zip((A, B, C), x))
        first, goal = cell(start), cell(to)
        done, prev, heap = {first: 0.}, {}, [(0., first)]
        while heap:
            w, i = heappop(heap)
            if i == goal:
                break
            if w > done[i]:
                continue
            for s in np.ndindex(3, 3, 3):
                j = tuple(np.add(i, s) - 1)
                if j == i or min(j) < 0 or any(np.greater_equal(j, air.shape)):
                    continue
                c = w + np.hypot(np.hypot(s[0] - 1, s[1] - 1), (s[2] - 1) * 1.5) * (1 + 4 * max(0, (CLEAR + .001 - air[j]) * 1000) ** 2)
                if c < done.get(j, 1e9):
                    done[j], prev[j] = c, i
                    heappush(heap, (c, j))
        path = [goal]
        while path[-1] != first:
            path.append(prev[path[-1]])
        path = np.array([[A[i], B[j], C[k]] for i, j, k in path[::-1]])
        along = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]
        seed = np.array([[np.interp(along[-1] * j / n, along, path[:, c]) for c in range(3)] + [to[3] * j / n] for j in range(1, WAY)])
        if f == 2:
            seed[2] = [-.75, 1.75, .6, 0]               # knuckle right up before it stretches
        seed = seed.ravel()
        best = least_squares(way, seed, diff_step=2e-3, max_nfev=20)
        K, low = way(best.x, True)
        keys[f] = np.vstack([K, holds[1:]])
        say = lambda v: ' '.join(f'{1000 * x:.1f}' for x in v)
        print(f'brake {side} finger {f}: least air to the blade before contact {1000 * min(d for d, r, u in low if u < WAY - .6):.1f} mm, to the grip {1000 * min(r for d, r, u in low):.1f} mm')
        print('   pad to blade at 0, 25 … 100 %:', say([blades[j](at(h, ROLL[WAY + j])[0]).min() for j, h in enumerate(holds)]), 'mm; angles', [np.degrees(h).round(0).tolist() for h in (*K, holds[-1])])
    joints = [f * 3 + j for f in fingers for j in range(3)]
    return dict(joints=joints, roll=np.round(ROLL, 4).tolist(), keys=[[np.round(q, 5).tolist() for f in fingers for q in H.bones(f, keys[f][i])] for i in range(len(AT))])


def saddle(b):
    """Fingers of the right hand laid on the saddle, joint by joint, from the open hand."""
    H = Hand(b, 'R')
    solid = Solid(b['saddle'], .0015)
    m = np.array(b['onSaddle']).reshape(4, 4).T
    place = (m[:3, :3] @ H.place[0], m[:3, :3] @ H.place[1] + m[:3, 3])
    q = list(H.open)
    say = {}
    for f in range(1, 5):
        ids = [f * 3 + 1, f * 3 + 2, f * 3 + 3]

        def cost(x):
            t = list(q); t[f * 3:f * 3 + 3] = H.bones(f, x)
            X, o, _ = H.skin(t, place, ids)
            d = solid(X)
            e = [d[o == i].min() for i in ids]
            return np.array([min(0, e[0]) * 1500, e[1] * (1500 if e[1] < 0 else 250), (e[2] + .0002) * (1500 if e[2] < 0 else 500), x[3] * .5, max(0, -x[0] - .35) * 4, max(0, -x[1]) * 4, max(0, -x[2]) * 4, (x[2] - .5 * x[1]) * .15])
        best = None
        for seed in ([.2, .3, .2, 0], [.6, .3, .2, 0], [0, .6, .4, 0], [.3, .8, .4, 0]):
            r = least_squares(cost, seed, diff_step=2e-3, max_nfev=60)
            if best is None or r.cost < best.cost:
                best = r
        q[f * 3:f * 3 + 3] = H.bones(f, best.x)
    ids = [1, 2, 3]
    base = [Rot.from_quat(x).as_rotvec() for x in q[:3]]

    def thumb(x):
        t = list(q); t[0] = Rot.from_rotvec(base[0] + x[:3]).as_quat(); t[1] = Rot.from_rotvec(base[1] * x[3]).as_quat(); t[2] = Rot.from_rotvec(base[2] * x[4]).as_quat()
        return t

    def cost(x):
        X, o, _ = H.skin(thumb(x), place, ids)
        d = solid(X); e = [d[o == i].min() for i in ids]
        return np.array([min(0, e[0] - .0005) * 1500, min(0, e[1]) * 1500, (e[2] + .0002) * (1500 if e[2] < 0 else 300), *(x[:3] * .5), (x[3] - 1) * .3, (x[4] - 1) * .3])
    r = min((least_squares(cost, s + [1, 1], diff_step=2e-3, max_nfev=60) for s in ([0, 0, 0], [.4, 0, 0], [-.4, 0, 0], [0, .4, 0], [0, -.4, 0], [0, 0, .4], [0, 0, -.4])), key=lambda r: r.cost)
    q = thumb(r.x)
    X, o, _ = H.skin(q, place)
    d = solid(X)
    print('hand on the saddle, mm: palm', round(1000 * d[o == 0].min(), 1), 'thumb and fingers', [round(1000 * d[(o - 1) // 3 == f].min(), 1) if f else round(1000 * d[(o >= 1) & (o <= 3)].min(), 1) for f in range(5)])
    return [np.round(x, 5).tolist() for x in q]


def job(a):
    b, what = a
    return saddle(b) if what is None else brake(b, *what)


def solve(b, cache):
    """Four solutions side by side; kept in `cache` until something they depend on changes."""
    need = {k: b[k] for k in ('pos', 'W', 'bones', 'J', 'M', 'bar', 'blade', 'saddle', 'onSaddle', 'rest')}
    h = hashlib.sha1(open(__file__, 'rb').read())
    for k, v in need.items():
        h.update(v.tobytes() if isinstance(v, np.ndarray) else json.dumps(v).encode())
    P = b['rest']['grip']['poses']
    if os.path.exists(cache):
        c = json.load(open(cache))
        if c['of'] == h.hexdigest():
            P.update(c['poses'])
            return
    with ProcessPoolExecutor(4) as ex:
        op, r1, r2, l1 = ex.map(job, [(need, w) for w in (None, ('R', (1,)), ('R', (2,)), ('L', (1,)))])
    both = dict(roll=r1["roll"], joints=r1['joints'] + r2['joints'], keys=[a + c for a, c in zip(r1['keys'], r2['keys'])])
    P.update(open=op, reach=dict(at=AT, R=both, L=l1))
    json.dump(dict(of=h.hexdigest(), poses=dict(open=P['open'], reach=P['reach'])), open(cache, 'w'))
