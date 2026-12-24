"""Helmet and backpack, generated around the finished body in its riding pose (called by fit.py)."""
import numpy as np
from scipy.spatial import cKDTree

unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((np.asarray(x, float) - a) / (b - a), 0, 1))
hexc = lambda h: np.array([((c / 255 + .055) / 1.055) ** 2.4 if c > 10 else c / 255 / 12.92 for c in (h >> 16, (h >> 8) & 255, h & 255)])
SHELL, SHELL2, DARK, FOAM = hexc(0xe4e5e3), hexc(0xb9bcbd), hexc(0x141516), hexc(0x1b1c1e)
PACK, PACK2, WEB, ZIP, GREY = hexc(0x3d454e), hexc(0x333a42), hexc(0x202326), hexc(0x0d0e0f), hexc(0x8f959a)


class Parts:
    def __init__(self, nb):
        self.p, self.t, self.u, self.c, self.r, self.w, self.k, self.nb = [], [], [], [], [], [], 0, nb

    def grid(self, P, uv, col, rough, W, loop=False, flip=False):
        """P: rows x cols x 3."""
        R, C = P.shape[:2]
        i, j = np.meshgrid(np.arange(R - 1), np.arange(C if loop else C - 1), indexing='ij')
        a, b, c, d = i * C + j, i * C + (j + 1) % C, (i + 1) * C + (j + 1) % C, (i + 1) * C + j
        t = np.stack([np.stack([a, b, c], -1), np.stack([a, c, d], -1)], 2).reshape(-1, 3)
        self.add(P.reshape(-1, 3), t[:, ::-1] if flip else t, uv, col, rough, W)

    def add(self, p, t, uv, col, rough, W):
        n = len(p)
        full = lambda x, k: np.broadcast_to(np.asarray(x, float).reshape(-1, k) if np.ndim(x) else np.full((1, k), x), (n, k)).copy()
        self.p.append(p); self.t.append(np.asarray(t) + self.k); self.u.append(full(uv, 2)); self.c.append(full(col, 3))
        self.r.append(full(rough, 1)[:, 0]); self.w.append(full(W, self.nb)); self.k += n

    def done(self, M):
        p, t = np.concatenate(self.p), np.concatenate(self.t)
        e = p[t]
        fn = np.cross(e[:, 1] - e[:, 0], e[:, 2] - e[:, 0])
        ok = np.linalg.norm(fn, axis=1) > 1e-10
        t, fn = t[ok], fn[ok]
        # smooth over vertices at the same place (closed rings, seams)
        _, inv = np.unique(np.round(p / 2e-5).astype(np.int64), axis=0, return_inverse=True)
        n = np.zeros((inv.max() + 1, 3))
        for k in range(3):
            np.add.at(n, inv[t[:, k]], fn)
        n = unit(n)[inv]
        return dict(pos=p @ M[:3, :3].T + M[:3, 3], nor=n @ M[:3, :3].T, uv=np.concatenate(self.u), color=np.concatenate(self.c),
                    rough=np.concatenate(self.r), W=np.concatenate(self.w), tri=t)


class Surface:
    """Closest points on a part of the body, densely sampled; in the frame of one bone."""

    def __init__(self, b, M, keep, smooth=0):
        tri = b['tri'][keep]
        inv = np.linalg.inv(M)
        p = b['pos'] @ inv[:3, :3].T + inv[:3, 3]
        self.p, self.tri = p, tri
        k = 8
        ba = np.array([(i / k, j / k, 1 - (i + j) / k) for i in range(k + 1) for j in range(k + 1 - i)])
        n = b['nor'][keep] @ inv[:3, :3].T
        self.q = np.einsum('kc,tci->tki', ba, p[tri]).reshape(-1, 3)
        self.n = unit(np.einsum('kc,tci->tki', ba, n).reshape(-1, 3))
        self.w = np.einsum('kc,tci->tki', ba, b['W'][tri]).reshape(-1, b['W'].shape[1])
        self.tree = cKDTree(self.q)

    def near(self, x, k=12):
        d, i = self.tree.query(x, k=k)
        g = 1 / (d + 2e-3) ** 2
        g /= g.sum(1, keepdims=True)
        mix = lambda a: (a[i] * g[..., None]).sum(1)
        return self.q[i[:, 0]], unit(mix(self.n)), mix(self.w)


def spline(P, n):
    """Centripetal-ish Catmull–Rom through P, n points evenly spaced."""
    P = np.asarray(P, float)
    Q = np.concatenate([[2 * P[0] - P[1]], P, [2 * P[-1] - P[-2]]])
    out = []
    for i in range(1, len(Q) - 2):
        t = np.linspace(0, 1, 40, endpoint=False)[:, None]
        a, b, c, d = Q[i - 1:i + 3]
        out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3))
    out = np.concatenate(out + [P[-1:]])
    return even(out, n)


def even(c, n):
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))])
    return np.stack([np.interp(np.linspace(0, s[-1], n), s, c[:, k]) for k in range(c.shape[1])], 1)


def ribbon(G, path, nrm, half, thick, W, col, rough=1.0, edge=None):
    """A flat band with rounded edges along `path`, its underside on the path."""
    tan = unit(np.gradient(path, axis=0))
    nrm = unit(nrm - tan * (nrm * tan).sum(1, keepdims=True))
    side = np.cross(tan, nrm)
    half, thick = np.broadcast_to(half, len(path)), np.broadcast_to(thick, len(path))
    prof = [(-1, .0), (-1.0, .55), (-.86, .95), (-.4, 1.08), (.4, 1.08), (.86, .95), (1.0, .55), (1, .0)]
    P = np.stack([path + side * (half * a)[:, None] + nrm * (thick * h)[:, None] for a, h in prof], 1)
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))])
    uv = np.stack([np.stack([np.full(len(s), a * float(half.mean())), s], 1) for a, _ in prof], 1) / .05
    c = np.broadcast_to(col, (len(path), len(prof), 3)).copy()
    if edge is not None:
        c[:, [0, 1, 2, 5, 6, 7]] = edge
    G.grid(P, uv.reshape(-1, 2), c.reshape(-1, 3), rough, np.repeat(W, len(prof), 0))


def helmet(b, G, H):
    bones = b['bones']
    M = b['M'][bones.index('Head')].copy()
    M[:3, 3] -= M[:3, :3] @ b['J'][bones.index('Head')]           # A-pose coordinates of the head -> riding pose
    W = np.zeros(len(bones)); W[bones.index('Head')] = 1
    on = b['W'][:, bones.index('Head')][b['tri']].min(1) > .6
    S = Surface(b, M, on)
    C = np.array([0, 1.752, -.004])
    ax = np.array([.115, .143, .152])
    vents = ((0.0, .062, ((-.70, -.20), (-.06, .34), (.48, .80))), (.27, .058, ((-.66, -.26), (-.10, .32), (.44, .74))), (.52, .05, ((-.50, -.12), (.02, .46))))
    # rows run from the front rim to the back rim, close together where a vent has its walls
    f = [.27, .395, .52, .62, .70, .78, .845, .90, .945]
    for c, w, _ in vents:
        f += [c + k * w for k in (-1.08, -1.0, -.93, -.85, -.68, -.36, .36, .68, .85, .93, 1.0, 1.08) if c + k * w > .01]
    f = np.array(sorted(set(np.round(f, 4))))
    f = np.concatenate([-f[::-1], [0], f])

    def shell(across, th):
        """across: -1 left … 1 right, th: angle from straight up, + = back."""
        ph = across * np.pi / 2 * (1 - .06 * np.sin(np.clip(th, -1.5, 1.5)))
        P = np.stack([np.sin(ph) * ax[0], np.cos(ph) * np.cos(th) * ax[1], np.cos(ph) * np.sin(th) * ax[2]], -1)
        fz = np.clip(-P[..., 2] / ax[2], 0, 1) ** 2
        P[..., 0] *= 1 - .10 * fz                                                # narrower at the forehead
        P[..., 1] -= .010 * fz * np.clip(P[..., 1] / ax[1], 0, 1)
        return P + C

    def rim(P):
        u = np.arctan2(P[..., 0], -P[..., 2])
        fr, sd, bk = np.clip(np.cos(u), 0, 1), np.abs(np.sin(u)), np.clip(-np.cos(u), 0, 1)
        return 1.752 + .034 * fr ** 1.5 + .006 * sd ** 4 - .05 * bk ** 1.3

    def end(sign):                                                                 # where each row meets the rim
        lo, hi = np.zeros(len(f)), np.full(len(f), sign * 2.2)
        for _ in range(40):
            m = (lo + hi) / 2
            Q = shell(f, m)
            up = Q[..., 1] > rim(Q)
            lo, hi = np.where(up, m, lo), np.where(up, hi, m)
        return lo
    t0, t1 = end(-1), end(1)
    # columns follow the round ends of the vents, about 2 mm apart where an end has its wall; between two lines of vents
    # they change over from one layout to the other
    LIP = np.array([1.24, 1.10, .97, .85, .72])

    def columns(band, x, a, z):
        c, w, spans = vents[band]
        spans = (*spans, (.60, .84))[:3]
        x = min(abs(x), .78) ** 2.4
        knots = [a]
        for lo, hi in spans:
            r = (hi - lo) / 2 * (LIP - x) ** (1 / 3.2)
            knots += [*((lo + hi) / 2 - r), *((lo + hi) / 2 + r[::-1])]
        knots = np.array([*knots, z])
        out = []
        for i in range(len(knots) - 1):
            n = 1 if i % 5 and i < 30 else (3, 3, 2, 3, 2, 3, 4)[i // 5]
            out.append(knots[i] + (knots[i + 1] - knots[i]) * np.arange(n) / n)
        return np.append(np.concatenate(out), z)
    C1 = len(columns(0, 0, -1.3, 1.6))
    k = np.linspace(0, 1, C1)
    th = np.empty((len(f), C1))
    for i, v in enumerate(np.abs(f)):
        a, z = t0[i] / (np.pi / 2), t1[i] / (np.pi / 2)
        e = [(v - c) / w for c, w, _ in vents]
        j = int(np.argmin(np.abs(e)))
        row = columns(j, e[j], a, z)
        n = j + (1 if e[j] > 0 else -1)
        if abs(e[j]) > 1 and 0 <= n < 3:                                          # between two lines
            u = (abs(e[j]) - 1) / (abs(e[j]) + abs(e[n]) - 2) if abs(e[n]) > 1 else 1
            row = row * (1 - u) + columns(n, e[n], a, z) * u
        elif abs(e[j]) > 1:                                                       # down to the ear
            u = sm(.57, .90, v)
            row = row * (1 - u) + (a + (z - a) * k) * u
        row = np.clip(row, a, z)
        th[i] = np.maximum.accumulate(row + 1e-4 * np.arange(C1)) * np.pi / 2
        th[i] = np.minimum(th[i], t1[i] - 1e-4 * np.arange(C1)[::-1])
        th[i, 0], th[i, -1] = t0[i], t1[i]
    # the first columns make the dark band along the rim
    arc = .014 / (.14 * np.maximum(np.cos(f * np.pi / 2), .12))
    th[:, 1], th[:, -2] = np.minimum(t0 + arc, th[:, 2]), np.maximum(t1 - arc, th[:, -3])
    P = shell(np.repeat(f[:, None], C1, 1), th)
    # the outermost rows would end in a hole above the ear: one more row, on the rim itself
    def ear(row):
        u0, u1 = (np.arctan2(row[i, 0], -(row[i, 2] - C[2])) for i in (0, -1))
        u = u0 + (u1 - u0) * k
        Q = np.stack([np.sin(u) * ax[0], 0 * u, C[2] - np.cos(u) * ax[2]], 1)
        Q[:, 1] = rim(Q)
        Q[:, [0, 2]] *= np.sqrt(1 - ((Q[:, 1:2] - C[1]) / ax[1]) ** 2)
        return Q
    P = np.concatenate([ear(P[0])[None], P, ear(P[-1])[None]])
    f, th = np.concatenate([[-1], f, [1]]), np.concatenate([th[:1], th, th[-1:]])
    along, across = th / (np.pi / 2), np.repeat(f[:, None], C1, 1)
    vent = np.zeros(along.shape)
    for c, w, spans in vents:
        for lo, hi in spans:
            for s in ((1, -1) if c else (1,)):
                q = np.abs((along - (lo + hi) / 2) / ((hi - lo) / 2)) ** 3.2 + np.abs((across - s * c) / w) ** 2.4
                vent = np.maximum(vent, 1 - sm(.74, 1.15, q))
    N = unit((P - C) / ax ** 2)
    above = P[..., 1] - rim(P)
    ridge = .0022 * np.cos(across * np.pi * 7.6) * sm(.02, .06, above) * (1 - vent)
    P = P - N * (.0115 * vent)[..., None] + N * ridge[..., None]
    trim = np.zeros(vent.shape, bool); trim[:, [0, -1]] = True; trim[[0, -1]] = True
    foam = sm(.45, .85, vent)                                                     # the shell's colour goes over the lip into the wall
    col = np.where(trim[..., None], DARK, SHELL * (1 - foam[..., None]) + DARK * foam[..., None])
    rough = np.where(trim, 1.7, .9 + 1.7 * foam)
    uv = np.stack([across * 3, along * 4], -1).reshape(-1, 2)
    H.grid(P, uv, col.reshape(-1, 3), rough.reshape(-1, 1), W)
    loop = np.concatenate([P[:, 0], P[-1, 1:-1], P[::-1, -1], P[0, -2:0:-1]])    # all round: front, right ear, back, left ear
    U = len(loop)
    u = np.arctan2(loop[:, 0], -(loop[:, 2] - C[2])) % (2 * np.pi)
    inwards = unit((C - loop) * [1, 0, 1])
    # rim: rolled inwards, then the foam up to the hair
    lip = [loop]
    base, inw = loop, inwards
    for a, dn in ((.0025, .0035), (.007, .0055), (.0125, .0045), (.0165, .001), (.0185, -.012), (.021, -.03)):
        lip.append(base + inw * a + [0, -dn, 0])
    lip = np.array(lip)
    H.grid(lip, 0, np.concatenate([np.repeat(DARK[None], U, 0), np.repeat(FOAM[None], U * (len(lip) - 1), 0)]), 2.4, W, loop=True)
    # air between hair and shell
    d, i = cKDTree(P.reshape(-1, 3)).query(S.q[S.q[:, 1] > 1.79])
    q = S.q[S.q[:, 1] > 1.79]
    out = ((q - C) ** 2 / (ax - .012) ** 2).sum(1)
    print(f'helmet: hair to shell {1000 * d.min():.0f} mm at the closest, {int((out > 1).sum())} of {len(q)} samples above the foam')
    # straps: in front of and behind the ear to a divider below it, then under the chin
    for s in (1, -1):
        def strap(pts, n, off=.0022, half=.0065):
            c = spline(pts, n)
            for _ in range(3):
                q, nn, _w = S.near(c)
                lift = ((c - q) * nn).sum(1)
                free = np.linspace(0, 1, n)
                c = np.where((lift < off)[:, None], q + nn * off, c)
                c[1:-1] = .25 * c[:-2] + .5 * c[1:-1] + .25 * c[2:]
            q, nn, _w = S.near(c)
            ribbon(G, c, nn, half, .0016, np.repeat(W[None], n, 0), WEB, 1.0)
            return c
        k = lambda deg: np.argmin(np.abs((np.degrees(u) * 1 - (deg if s > 0 else 360 - deg) + 180) % 360 - 180))
        a, bk = lip[4][k(66)], lip[4][k(122)]
        yoke = S.near(np.array([[s * .085, 1.655, -.006]]))[0][0] + [s * .003, 0, 0]
        chin = S.near(np.array([[0, 1.615, -.082]]))[0][0] + [0, -.003, 0]
        strap([a, (a + yoke) / 2 + [s * .002, 0, -.012], yoke], 14)
        strap([bk, (bk + yoke) / 2 + [s * .003, -.004, .012], yoke], 14)
        strap([yoke, yoke * .45 + chin * .55 + [s * .022, -.012, 0], chin], 18)
    return M


def backpack(b, G):
    bones = b['bones']
    ix = {n: i for i, n in enumerate(bones)}
    M = b['M'][ix['Spine2']].copy()
    M[:3, 3] -= M[:3, :3] @ b['J'][ix['Spine2']]
    arm = [i for n, i in ix.items() if any(k in n for k in ('Arm', 'Upper', 'Fore', 'Hand', 'Finger', 'Head', 'Thigh', 'Calf'))]
    body = b['W'][:, arm].sum(1)[b['tri']].max(1) < .55
    S = Surface(b, M, body)
    # the back as a height field
    back = S.q[S.n[:, 2] > .15]
    tree = cKDTree(back[:, :2])

    def zback(x, y):
        d, i = tree.query(np.stack([x, y], -1).reshape(-1, 2), k=24)
        return back[i, 2].mean(1).reshape(np.shape(x))
    ys = np.linspace(1.06, 1.50, 12)
    print('back line', np.round(zback(np.zeros(12), ys), 3))
    y0, y1, hw, dep = 1.055, 1.475, .142, .125
    Wp = np.zeros(len(bones)); Wp[ix['Spine2']] = .72; Wp[ix['Spine1']] = .28

    def box(y0, y1, hw, dep, z0, rows, cols, e, col, rough, top=1.0, inner=True, sag=0.0):
        """Soft box; its front follows the back line z0(x, y), depth outwards."""
        t = np.linspace(-np.pi / 2, np.pi / 2, rows)
        cy, r = np.sign(np.sin(t)) * np.abs(np.sin(t)) ** (2 / e), np.abs(np.cos(t)) ** (2 / e)
        a = np.linspace(0, 2 * np.pi, cols, endpoint=False)
        cx, cz = np.sign(np.cos(a)) * np.abs(np.cos(a)) ** (2 / e), np.sign(np.sin(a)) * np.abs(np.sin(a)) ** (2 / e)
        yy = (y0 + y1) / 2 + cy * (y1 - y0) / 2
        f = (yy - y0) / (y1 - y0)
        wide = hw * (1 + (top - 1) * f)
        x = (r * wide)[:, None] * cx[None]
        Y = np.repeat(yy[:, None], cols, 1) + sag * np.outer(sm(.5, 1, f), np.abs(cx)) * -1
        deep = dep * (1 - .22 * f ** 2) * (1 + .10 * np.sin(np.pi * np.clip(f * 1.15, 0, 1)))
        zc = z0(x, Y)
        z = zc + (deep / 2)[:, None] * (1 + r[:, None] * cz[None])
        P = np.stack([x, Y, z], -1)
        per = np.cumsum(np.concatenate([[0], np.hypot(np.diff(cx) * hw, np.diff(cz) * dep / 2)]))
        uv = np.stack(np.broadcast_arrays(per[None], yy[:, None]), -1) / .05
        G.grid(P, uv.reshape(-1, 2), col, rough, Wp, loop=True, flip=True)
        return P
    line = lambda x, y: np.maximum(zback(x * .8, np.clip(y, 1.08, 1.46)), zback(x * 0, np.clip(y, 1.08, 1.46)) - .012) + .003
    P = box(y0, y1, hw, dep, line, 34, 56, 4.2, PACK, 1.0, top=.90, sag=.012)
    outz = lambda x, y: line(x, y) + dep * (1 - .22 * ((y - y0) / (y1 - y0)) ** 2) * (1 + .1 * np.sin(np.pi * np.clip((y - y0) / (y1 - y0) * 1.15, 0, 1))) - .008
    box(y0 + .03, y0 + .235, .108, .04, outz, 22, 44, 3.6, PACK2, 1.0, top=.97)
    # details: zips, a light strip, the grab loop
    def tube(path, r, col, rough=1.0, n=8, half=None):
        path = np.asarray(path)
        tan = unit(np.gradient(path, axis=0))
        ref = np.array([0, .31, .95]); a = unit(np.cross(tan, ref)); c = np.cross(tan, a)
        g = np.linspace(0, 2 * np.pi, n, endpoint=False)
        Q = path[:, None] + r * (a[:, None] * np.cos(g)[None, :, None] * (half or 1) + c[:, None] * np.sin(g)[None, :, None])
        G.grid(Q, 0, col, rough, Wp, loop=True, flip=False)
    # the outermost surface of the pack over (x, y)
    solid = cKDTree(np.concatenate(G.p)[:, :2] * 1.0)
    allp = np.concatenate(G.p)

    def skin(x, y):
        d, i = solid.query(np.stack([x, y], 1), k=10)
        near = np.where(d < .02, allp[i, 2], -9)
        return near.max(1)
    a = np.linspace(-1, 1, 46)
    x = .100 * np.sin(a * np.pi / 2); y = 1.442 - .26 * np.abs(a) ** 5 - .012 * a ** 2
    z = outz(x, y) + .008
    tube(np.stack([x, y - .035, z + .0005], 1), .0032, ZIP, .7)
    x = np.linspace(-.080, .080, 30); y = np.full(30, y0 + .205)
    zz = outz(x, y) + .04 * (1 - .22 * .85 ** 2) + .002
    tube(np.stack([x, y - .004, zz], 1), .003, ZIP, .7)
    zz = outz(x, y * 0 + y0 + .13) + .0425
    q = np.stack([x, np.full(30, y0 + .13), zz], 1)
    ribbon(G, q, np.tile([[0, 0, 1.]], (30, 1)), .008, .0022, np.repeat(Wp[None], 30, 0), GREY, .7)
    t = np.linspace(0, np.pi, 18)
    zt = float(line(np.zeros(1), np.array([1.47]))[0]) + .03
    tube(np.stack([.035 * np.cos(t), 1.462 + .034 * np.sin(t), np.full(18, zt)], 1), .004, WEB, 1.0, half=2.2)

    # straps: out of the pack behind the shoulder, over it, down the chest, back under the arm to the pack's foot
    for s in (1, -1):
        zt = float(line(np.array([s * .06]), np.array([1.43]))[0])
        zb = float(line(np.array([s * .12]), np.array([1.12]))[0])
        G0 = [[s * .062, 1.425, zt + .012], [s * .078, 1.52, .085], [s * .092, 1.545, .02], [s * .105, 1.50, -.075], [s * .118, 1.40, -.125], [s * .138, 1.29, -.115], [s * .172, 1.20, -.05], [s * .175, 1.145, .05], [s * .135, 1.10, zb + .012]]
        n = 76
        c = spline(G0, n)
        k = np.linspace(0, 1, n)
        hold = sm(0, .09, k) * (1 - sm(.93, 1, k))
        for it in range(14):
            q, nn, w = S.near(c)
            pull = q + nn * .004
            c = c * (1 - .75 * hold[:, None]) + pull * .75 * hold[:, None]
            c[1:-1] = .25 * c[:-2] + .5 * c[1:-1] + .25 * c[2:]
            if it < 11:
                c = even(c, n)
        q, nn, w = S.near(c, 40)
        lift = ((c - q) * nn).sum(1)
        c = c + nn * (np.clip(.004 - lift, 0, .05) * hold)[:, None]
        for _ in range(4):
            nn[1:-1] = unit(.25 * nn[:-2] + .5 * nn[1:-1] + .25 * nn[2:])
        pad = 1 - sm(.50, .56, k)
        half, thick = .012 + .019 * pad * sm(0, .1, k) + .006 * pad, .003 + .009 * pad
        wm = Wp[None] * (1 - hold[:, None]) + w * hold[:, None]
        for _ in range(6):
            wm[1:-1] = .25 * wm[:-2] + .5 * wm[1:-1] + .25 * wm[2:]
        ribbon(G, c, nn, half, thick, wm, PACK2, 1.0, edge=WEB)
        i = int(.545 * n)                                              # ladder buckle at the end of the padding
        ribbon(G, c[i - 2:i + 3] + nn[i - 2:i + 3] * .004, nn[i - 2:i + 3], .017, .0045, wm[i - 2:i + 3], ZIP, .5)
        print('strap', 'R' if s > 0 else 'L', 'highest', c[:, 1].max().round(3), 'length', np.linalg.norm(np.diff(c, axis=0), axis=1).sum().round(2))
    return M


def build_gear(b):
    H, P1, P2 = (Parts(len(b['bones'])) for _ in range(3))
    MH = helmet(b, P1, H)
    MP = backpack(b, P2)
    a, c = P2.done(MP), P1.done(MH)
    pack = {k: np.concatenate([a[k], c[k] + (len(a['pos']) if k == 'tri' else 0)]) for k in a}
    return dict(pack=pack, helmet=H.done(MH))
