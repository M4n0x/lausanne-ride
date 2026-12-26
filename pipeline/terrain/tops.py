"""Gardens, courts, car parks and a pitch that lie on a garage, a cellar or a hall: ground, not houses (w19).

swissBUILDINGS3D and OSM file what is under them as buildings, so the game drew a block with a photo of the lawn as its roof, or an open box.
The laser of 2025 calls their top "ground" (class 2). `tops.json` lists them, one area per level: a reason, the outline, the ground points'
heights (cells as in laser25.json) and the walls round it. Whoever needs one of these reads it here:

  terrain      laser25.areas() takes the areas along with its own: surface.bare(), survey_fixes.apply() and the raw grid have the ground on top
  footprints   ground() is no house: open_ground(fps) takes it out of the outlines of a build that still had the block
  buildings    clear(all_b): a whole house goes (its number stays), of a house with a garden beside it only the garden's part
  walls        join(): the outer face on the outline, foot and top as measured, with the parapet or railing the laser shows

PLACES says which (looked at on the aerial photo and on the laser, one by one). Whole houses first, then houses with a garden part, then ground
beside and between houses that was left out as "mostly in houses" or as not joined to the ground around.

  PREPARED=<pickle of buildings/build.py prepare()['all_b'] as [{fp, kind}]> LASER=<folder with pts.npy, cls.npy, off.npy> \\
      .venv/bin/python -W ignore pipeline/terrain/tops.py [name ...]      # measures (all, or these anew) -> tops.json"""
import json
import os

import numpy as np
import shapely
from shapely.geometry import LineString, Point, Polygon

HERE = os.path.dirname(os.path.abspath(__file__))
FILE = os.path.join(HERE, 'tops.json')
_data = None


def records():
    global _data
    if _data is None:
        _data = json.load(open(FILE))['areas'] if os.path.exists(FILE) else []
    return _data


def outline(a):
    """The area without the pavilions that stand on it (`keep`)."""
    p = Polygon(a['poly']).buffer(0)
    return p.difference(shapely.union_all([Polygon(k) for k in a['keep']]).buffer(0.3, join_style='mitre')) if a.get('keep') else p


def ground():
    """The outlines that are no house, as one shape."""
    return shapely.union_all([outline(a) for a in records() if a.get('house')])


def open_ground(fps):
    """[(polygon, foot)] without the tops. What is left of a house as a strip along them goes too."""
    g = ground().buffer(0.05)
    shapely.prepare(g)
    out = []
    for p, foot in fps:
        if g.intersects(p):
            left = p.difference(g).buffer(-0.35, join_style='mitre').buffer(0.35, join_style='mitre')
            out += [(q, foot) for q in shapely.get_parts(left) if q.geom_type == 'Polygon' and q.area > 1.0]
        else:
            out.append((p, foot))
    return out


# ------------------------------------------------------------------------------------------------------------ the buildings (pipeline/buildings/build.py)
def fill_pits(H, meta, log=print):
    """A single point of the grid at the edge of a top that kept the garage's floor: a hole in the garden one falls into. It gets its neighbours' height."""
    x, z = np.meshgrid(meta['x0'] + meta['res'] * np.arange(H.shape[1]), meta['z0'] + meta['res'] * np.arange(H.shape[0]))
    g = shapely.union_all([outline(a) for a in records()]).buffer(3.0)
    shapely.prepare(g)
    n = np.stack([np.roll(H, s, (0, 1)) for s in ((-1, -1), (-1, 0), (-1, 1), (0, -1), (0, 1), (1, -1), (1, 0), (1, 1))])
    n.sort(0)
    pit = H < n[1] - 1.0
    pit[pit] = shapely.contains_xy(g, x[pit], z[pit])
    log(f'tops: {int(pit.sum())} single pits filled')
    return np.where(pit, np.median(n, 0), H)


PARAPET_TOP = 2.0     # m over the garden: what ends below this over a garage is its own wall or roof; higher stands a house


def clear(all_b, clip, stats, parts=False):
    """A house that is all garden goes: its number stays, with nothing behind it (like the houses pulled down, apply_laser). From a house with a garden beside
    it go outline, roof and walls of the garden's part. clip(T, polygon): build.clip_tris. parts: only houses that keep a part."""
    tops = [(outline(a), a['top'], a) for a in records() if a.get('house')]
    tree = shapely.STRtree([t[0] for t in tops])
    for i, b in enumerate(all_b):
        fp = b['fp']
        if fp.is_empty:
            continue
        mine = [tops[int(k)] for k in tree.query(fp, predicate='intersects')]
        mine = [t for t in mine if t[0].intersection(fp).area > max(min(6.0, 0.3 * fp.area), min(0.04 * fp.area, 0.5 * t[0].area))]
        if not mine:
            continue
        g = shapely.union_all([t[0] for t in mine])
        left = fp.difference(g.buffer(0.05)).buffer(-0.35, join_style='mitre').buffer(0.35, join_style='mitre')
        left = shapely.union_all([q for q in shapely.get_parts(left) if q.geom_type == 'Polygon' and q.area > 4.0])
        if left.area < 0.12 * fp.area:
            if parts:
                continue
            b.update(fp=Polygon(), walls=None, floor=None, roofs=[], gone='its top is ground: ' + mine[0][2]['name'])
            b.pop('shown', None), b.pop('source', None)
            stats['tops_gone'] += 1
            continue
        stats['tops_cut'] += 1
        near = [(t[0].buffer(0.45), t[1] + PARAPET_TOP) for t in mine]
        for k in ('roofs', 'shown', 'source'):
            if k in b:
                new = []
                for u, T, rp in b[k]:
                    for q, y in near:
                        low = T[:, :, 1].max(1) < y
                        if low.any():
                            T = np.concatenate([T[~low], *clip(T[low], q)]) if len(T) else T
                    if len(T):
                        new.append((u, T, rp if T[:, :, 1].min() > max(y for _, y in near) else rp.buffer(0).difference(g)))
                b[k] = new
        if b['walls'] is not None and len(b['walls']):
            W = b['walls']
            c, out = W.mean(1), np.zeros(len(W), bool)
            for q, y in near:
                out |= (W[:, :, 1].max(1) < y) & shapely.contains_xy(q, W[:, :, 0], W[:, :, 2]).all(1)
            # (and what is left of the garage's own walls away from the house)
            low = W[:, :, 1].max(1) < max(y for _, y in near)
            out |= low & ~shapely.contains_xy(left.buffer(0.8), c[:, 0], c[:, 2])
            b['walls'] = W[~out]
        if b['floor'] is not None and len(b['floor']):
            F = clip(b['floor'], g)
            b['floor'] = np.concatenate(F) if F else np.zeros((0, 3, 3))
        b['fp'] = under_walls(left, fp, b['walls'], max(t[1] for t in mine))


def under_walls(left, fp, W, ground):
    """The outline `left` of a house after its garden was cut from fp, with the strips under the walls that stand on the garden's `ground` put
    back. The gardens are drawn on a 1 m grid and took up to 2.5 m of the house with them: its wall was drawn and nobody was held by it
    (355 m of wall on 31 houses, w19)."""
    if W is None or not len(W) or left.is_empty:
        return left
    foot, high = W[:, :, 1].min(1), np.ptp(W[:, :, 1], axis=1)
    n = np.cross(W[:, 1] - W[:, 0], W[:, 2] - W[:, 0])
    stands = (foot < ground + 0.8) & (W[:, :, 1].max(1) > ground + 2) & (high > 1.5) & (np.abs(n[:, 1]) < 0.3 * np.linalg.norm(n, axis=1))
    lines = []
    for T in W[stands][:, :, [0, 2]]:
        k = max(((0, 1), (1, 2), (2, 0)), key=lambda e: np.hypot(*(T[e[0]] - T[e[1]])))
        if np.hypot(*(T[k[0]] - T[k[1]])) > 0.3:
            lines.append(T[list(k)])
    if not lines:
        return left
    walls = shapely.union_all(shapely.buffer(shapely.linestrings(lines), 0.15, cap_style='square', join_style='mitre'))
    walls = walls.intersection(fp).difference(left)
    if walls.area < 0.05:
        return left
    whole = shapely.union_all([left, walls])         # ... and what lies between them and the house, up to 2 m
    between = whole.buffer(1.0, join_style='mitre').buffer(-1.0, join_style='mitre').intersection(fp).difference(whole)
    between = [q for q in shapely.get_parts(between) if q.geom_type == 'Polygon' and q.distance(walls) < 0.05 and q.distance(left) < 0.05]
    out = shapely.union_all([whole, *between])
    return shapely.union_all([q for q in shapely.get_parts(out.buffer(0.02).buffer(-0.02, join_style='mitre')) if q.geom_type == 'Polygon' and q.area > 0.3])


# ------------------------------------------------------------------------------------------------------------ the walls (pipeline/walls/build.py)
RAIL, PLAIN, NAMES, FREE = set(), set(), set(), set()      # (FREE: stand on the ground, hold up none: the panel over the gate at a ramp's foot lifted the ramp to its top)


def join(spots, drops, exact, fine, levels):
    """Adds the walls round the tops to the lists of build.py: low side on the right, foot and top at every point."""
    from even import straight      # (pipeline/walls: only build.py there asks)
    old = {n for a in records() for n in a.get('replaces', [])}
    for table in (spots, drops):
        table[:] = [s for s in table if s[0] not in old]
    for a in records():
        for n, w in enumerate(a.get('walls', [])):
            name = f"top-{a['name']}.{n}"
            NAMES.add(name)
            line = straight(w['p'])      # (traced on the raster of the points like the other faces: that is no bend)
            (drops if w['k'] == 'drop' else spots).append((name, [p[:2] for p in line]))
            levels[name] = (tuple(p[2] for p in line), tuple(p[3] for p in line))
            exact.add(name), fine.add(name)
            if w.get('r'):
                RAIL.add(name)
            if w.get('free'):
                FREE.add(name)
            if a.get('stone') is None:
                PLAIN.add(name)


# ------------------------------------------------------------------------------------------------------------ measuring
CELL, FLAT, SMALL = 0.5, 0.45, 12.0       # m: cells; more than FLAT between two neighbours is an edge between two levels; m2: smaller levels join the next
STEP, RUN, EVERY = 0.45, 2.0, 1.0         # m: least step of a wall, its least length, distance of the stations
LEDGE = 1.6                                # m: what lies so much lower within 3 to 4 m before a wall is its foot (steeper than a bank)
ROOF, GROUND = 6, 2

# (name, (x, z) in it, why); `whole`: all of the house there, else the part of it the laser calls ground that joins the point.
PLACES = json.load(open(os.path.join(HERE, 'tops_places.json'))) if os.path.exists(os.path.join(HERE, 'tops_places.json')) else []


class Points:
    X0, Z0, C, NX, NZ = -1260., -1510., 5., 504, 604

    def __init__(self, folder):
        self.P, self.K = (np.load(os.path.join(folder, n + '.npy'), mmap_mode='r') for n in ('pts', 'cls'))
        self.O = np.load(os.path.join(folder, 'off.npy'))

    def box(self, x0, z0, x1, z1):
        p, c = [], []
        a, b = max(0, int((x0 - self.X0) // self.C)), min(self.NX - 1, int((x1 - self.X0) // self.C))
        for j in range(max(0, int((z0 - self.Z0) // self.C)), min(self.NZ - 1, int((z1 - self.Z0) // self.C)) + 1):
            s = slice(self.O[j * self.NX + a], self.O[j * self.NX + b + 1])
            p.append(np.asarray(self.P[s])); c.append(np.asarray(self.K[s]))
        p, c = np.concatenate(p).astype(float), np.concatenate(c)
        m = (p[:, 0] >= x0) & (p[:, 0] <= x1) & (p[:, 1] >= z0) & (p[:, 1] <= z1)
        return p[m], c[m]


def parts(region, q, c, seed, whole, least=SMALL, roofs=()):
    """The levels of the ground in `region`: [polygon]. Cells of a roof are the house's, unless the whole house is a top."""
    from scipy import ndimage
    x0, z0, x1, z1 = region.bounds
    x0, z0 = np.floor(x0) - 1, np.floor(z0) - 1
    nx, nz = int((x1 - x0) / CELL) + 4, int((z1 - z0) / CELL) + 4
    X, Z = np.meshgrid(x0 + CELL * (np.arange(nx) + .5), z0 + CELL * (np.arange(nz) + .5))
    k = ((q[:, 1] - z0) / CELL).astype(int) * nx + ((q[:, 0] - x0) / CELL).astype(int)
    ok = (q[:, 0] > x0) & (q[:, 1] > z0) & (q[:, 0] < x0 + nx * CELL) & (q[:, 1] < z0 + nz * CELL)
    k, y, c = k[ok], q[ok, 2], c[ok]
    n2, n6 = (np.bincount(k[c == v], minlength=nx * nz).reshape(nz, nx) for v in (GROUND, ROOF))
    o = np.lexsort((y[c == GROUND], k[c == GROUND])); kk, yy = k[c == GROUND][o], y[c == GROUND][o]
    u, a, m = np.unique(kk, return_index=True, return_counts=True)
    G = np.full(nx * nz, np.nan); G[u] = yy[a + m // 2]; G = G.reshape(nz, nx)
    inn = shapely.contains_xy(region, X, Z)
    roof = np.zeros_like(inn) if whole else ndimage.binary_opening(inn & (n6 > n2), np.ones((3, 3)))
    g = inn & np.isfinite(G) & (n2 >= n6) & ~roof
    # the levels: neighbours (up to 1 m apart) without a step between them
    lab, now = np.zeros(g.shape, int), 0
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    J, I = np.nonzero(g); idx = np.full(g.shape, -1); idx[J, I] = np.arange(len(J)); ea, eb = [], []
    for dj, di in ((0, 1), (1, 0), (1, 1), (1, -1), (0, 2), (2, 0)):
        j, i = J + dj, I + di
        m = (j < nz) & (i < nx) & (i >= 0)
        t = np.flatnonzero(m); j, i = j[m], i[m]
        m = (idx[j, i] >= 0) & (np.abs(G[j, i] - G[J[t], I[t]]) < FLAT * (0.7 if dj + abs(di) > 1 else 0.6))
        ea.append(t[m]); eb.append(idx[j, i][m])
    ea, eb = np.concatenate(ea), np.concatenate(eb)
    nc, L = connected_components(coo_matrix((np.ones(len(ea)), (ea, eb)), shape=(len(J), len(J))), directed=False)
    size = np.bincount(L, minlength=nc) * CELL * CELL
    lab[J, I] = L + 1
    for v in np.flatnonzero(size < least):
        lab[lab == v + 1] = 0
    if not lab.any():
        return []
    d, (j, i) = ndimage.distance_transform_edt(lab == 0, return_indices=True)
    full = np.where(inn & ~roof & (d * CELL < (99 if whole else 2.0)), lab[j, i], 0)
    out = []
    for v in np.unique(full[full > 0]):
        m = ndimage.binary_opening(full == v, np.ones((3, 3))) if not whole else full == v
        if m.sum() * CELL * CELL < least:
            continue
        h = CELL / 2 + 0.02
        s = shapely.union_all(shapely.box(X[m] - h, Z[m] - h, X[m] + h, Z[m] + h))
        s = s.buffer(1.0, join_style='mitre').buffer(-1.0, join_style='mitre')
        s = s.simplify(0.62)                                    # (a staircase of cells along a slanting edge becomes that edge)
        out.append((s, float(np.median(G[m & g]))))
    if whole:                                                   # the outline is the house's own: a level reaches it
        out = [(p.buffer(1.2, join_style='mitre'), y) for p, y in out]
    cut, done = [], Polygon()
    for p, y in sorted(out, key=lambda t: -t[1]):               # the upper level has the edge
        p = p.intersection(region).difference(done)
        done = done.union(p)
        for r in shapely.get_parts(p.buffer(-0.05, join_style='mitre').buffer(0.05, join_style='mitre')):
            if r.geom_type == 'Polygon' and r.area >= least:
                cut += [v for v in shapely.get_parts(Polygon(np.round(Polygon(r.exterior).simplify(0.05).exterior.coords, 2)).buffer(0)) if v.area >= least]
    if seed is not None and not whole:
        s = Point(seed)
        near = [r for r in cut if r.distance(s) < 1.0]
        cut = near or cut
    return cut


def _unhook(Q):
    """Without the points where the line turns back on itself within a few metres (two edges of the outline, each moved onto its step)."""
    k = 1
    while k + 1 < len(Q):
        u, v = Q[k, :2] - Q[k - 1, :2], Q[k + 1, :2] - Q[k, :2]
        lu, lv = np.hypot(*u), np.hypot(*v)
        if min(lu, lv) < 2.6 and u @ v < -0.5 * lu * lv or min(lu, lv) < 0.06:
            Q, k = np.delete(Q, k, 0), max(1, k - 1)
        else:
            k += 1
    return Q


def walls(poly, q, c, houses, gap=1.6):
    """The walls round the area `poly`: where the ground outside lies lower (or the outside higher by a metre: the hill's wall)."""
    ring = shapely.geometry.polygon.orient(poly.simplify(0.15), 1.0)
    a = np.asarray(ring.exterior.coords)
    g = q[c == GROUND]
    shapely.prepare(houses)
    st = []
    for k in range(len(a) - 1):
        d = a[k + 1] - a[k]; L = float(np.hypot(*d))
        if L < 0.3:
            continue
        t = d / L; n = np.array([-t[1], t[0]])
        if ring.contains(Point(*((a[k] + a[k + 1]) / 2 + n * 0.05))):
            n = -n
        r = g[:, :2] - a[k]; u, v = r @ t, r @ n; m = (u > -1) & (u < L + 1) & (np.abs(v) < 5.2); u, v, y = u[m], v[m], g[m, 2]
        ra = q[:, :2] - a[k]; ua, va = ra @ t, ra @ n; m = (np.abs(va) < 0.6) & (ua > -.6) & (ua < L + .6); ua, ya = ua[m], q[m, 2]
        N = max(1, int(round(L / EVERY)))
        # where the step stands along this edge: the cut that parts both levels best
        best = []
        for e in np.arange(-0.9, 0.91, 0.1):
            i, o = y[(v < e - .15) & (v > e - .9) & (u > 0) & (u < L)], y[(v > e + .15) & (v < e + .9) & (u > 0) & (u < L)]
            if len(i) > 5 and len(o) > 5:
                best.append((abs(np.median(i) - np.median(o)), e))
        off = 0.0
        if best and max(best)[0] > STEP:
            near = [e for s, e in best if s > max(best)[0] - 0.1]
            off = float(np.median(near))
        for s in (np.arange(N) + .5) * L / N:
            w = np.abs(u - s) < 0.75
            i = y[w & (v < off - .25) & (v > off - 1.5)]
            for far in (1.6, 3.0):
                o = y[w & (v > off + .25) & (v < off + far)]
                if len(o) > 3:
                    break
            p = a[k] + t * s
            hidden = houses.contains(Point(*(p + n * 0.6))) or len(o) <= 3 and houses.distance(Point(*(p + n * 1.2))) < 0.6     # (no ground before it: the house's own wall)
            hi, lo = (np.median(i) if len(i) > 3 else np.nan), (np.median(o) if len(o) > 3 else np.nan)
            for near in (1.4, 2.9) if hi - lo > STEP else ():    # a ledge or a bed under 3 m deep before it: the 2 m ground has none, the wall goes down behind it
                o = y[w & (v > off + near) & (v < off + near + 1.5)]
                if len(o) > 3 and np.median(o) < lo - LEDGE:
                    lo = np.median(o)
            top = ya[np.abs(ua - s) < 0.6]
            over = top[(top > hi + 0.35) & (top < hi + 1.7)] if np.isfinite(hi) else top[:0]
            st.append(dict(k=k, s=s, L=L, p=p, t=t, n=n, off=off, hi=hi, lo=lo, hid=hidden, over=len(over), rise=float(np.percentile(over, 85) - hi) if len(over) > 1 else 0.0))
    if not st:
        return []
    # missing values from the neighbours along the ring
    for key in ('hi', 'lo'):
        v = np.array([e[key] for e in st]); ok = np.isfinite(v)
        if not ok.any():
            return []
        for j in np.flatnonzero(~ok):
            d = np.array([np.hypot(*(st[m]['p'] - st[j]['p'])) for m in np.flatnonzero(ok)])
            st[j][key] = v[ok][d.argmin()] if d.min() < 6 else np.nan
    out = []
    for sign in (1, -1):
        good = [not e['hid'] and np.isfinite(e['hi']) and np.isfinite(e['lo']) and sign * (e['hi'] - e['lo']) > (STEP if sign > 0 else 1.0) for e in st]
        n = len(st)
        if not any(good):
            continue
        for j in range(n):                                      # a hole of one or two stations closes
            if not good[j] and not st[j]['hid'] and any(good[j - m] for m in (1, 2)) and any(good[(j + m) % n] for m in (1, 2)) and np.isfinite(st[j]['hi']) and np.isfinite(st[j]['lo']):
                good[j] = True
        start = next((j for j in range(n) if good[j] and not good[j - 1]), 0)
        run, runs = [], []
        for j in [(start + m) % n for m in range(n)]:
            if good[j]:
                run.append(j)
            elif run:
                runs.append(run); run = []
        if run:
            runs.append(run)
        for run in runs:
            pts = []
            for m, j in enumerate(run):
                e = st[j]; o = e['p'] + e['n'] * e['off']
                first, last = m == 0 or st[run[m - 1]]['k'] != e['k'], m == len(run) - 1 or st[run[m + 1]]['k'] != e['k']
                if first and m == 0:
                    pts.append((o - e['t'] * min(EVERY / 2, e['s']), e))
                if first and m:                                  # the corner of two edges, each moved onto its step
                    f = st[run[m - 1]]; A = f['p'] + f['n'] * f['off']; det = f['t'][0] * e['t'][1] - f['t'][1] * e['t'][0]
                    w = o - A
                    corner = A + f['t'] * ((w[0] * e['t'][1] - w[1] * e['t'][0]) / det) if abs(det) > 0.25 else (a[e['k']] + (e['n'] * e['off'] + f['n'] * f['off']) / 2)
                    pts.append((corner if np.hypot(*(corner - a[e['k']])) < 1.6 else a[e['k']], e))
                pts.append((o, e))
                if last and m == len(run) - 1:
                    pts.append((o + e['t'] * min(EVERY / 2, e['L'] - e['s']), e))
            if len(run) == n:
                pts.append(pts[0])
            Q = np.array([(*p, min(e['hi'], e['lo']), max(e['hi'], e['lo'])) for p, e in pts])
            if np.hypot(*np.diff(Q[:, :2], axis=0).T).sum() < RUN:
                continue
            for col in (2, 3):
                v = np.pad(Q[:, col], 2, 'edge'); Q[:, col] = np.median(np.stack([v[m:len(v) - 4 + m] for m in range(5)]), 0)
            keep = _corners(Q)
            Q = Q[keep]
            Q = Q[np.r_[True, np.hypot(*np.diff(Q[:, :2], axis=0).T) > 0.06]]
            Q = _unhook(Q)
            if len(Q) < 2:
                continue
            low_right = np.array([-(Q[1] - Q[0])[1], (Q[1] - Q[0])[0]]) @ (st[run[0]]['n'] * sign) > 0
            if not low_right:
                Q = Q[::-1]
            seen, rise = np.mean([st[j]['over'] >= 1 for j in run]), [st[j]['rise'] for j in run if st[j]['rise'] > 0]
            thick = np.mean([st[j]['over'] >= 5 for j in run])
            step = float(np.median(Q[:, 3] - Q[:, 2]))
            rec = dict(p=np.round(Q, 2).tolist(), k='drop' if sign > 0 and thick > 0.6 and rise and 0.6 < np.median(rise) < 1.45 else 'osm')
            if sign > 0 and rec['k'] == 'osm' and step > 1.0 and seen > 0.25:
                rec['r'] = 1
            rec['_'] = f'{len(run)} m, step {step:.2f}, seen {seen:.2f}, thick {thick:.2f}, rise {np.median(rise) if rise else 0:.2f}'
            out.append(rec)
    return out


GATES = os.path.join(HERE, '..', 'buildings', 'gates.json')


def down_to_gates(W):
    """The foot of a wall lies as low as the drive to the gate in it (gates.json): the drive cuts into the bank before the wall."""
    for g in json.load(open(GATES))['gates']:
        gate = LineString([g['l'][:2], g['l'][2:]])
        for w in W:
            L = LineString([q[:2] for q in w['p']])
            if w['k'] == 'drop' or L.distance(gate) > 1.6:
                continue
            a, b = sorted(L.project(Point(q)) for q in gate.coords)
            if b - a < 0.6 * gate.length:
                continue
            Q = np.array(w['p'])
            s = np.array([L.project(Point(q[:2])) for q in Q])
            if (np.diff(s) <= 0).any() or min(np.interp((a, b), s, Q[:, 3])) < g['y'] + 1.5:
                continue
            at = np.unique(np.round(np.clip([a - 1.0, a - 0.2, b + 0.2, b + 1.0], 0, L.length), 2))
            at = np.array([v for v in at if np.abs(s - v).min() > 0.1])
            new = np.column_stack([np.array([L.interpolate(v).coords[0] for v in at]).reshape(-1, 2), np.interp(at, s, Q[:, 2]), np.interp(at, s, Q[:, 3])])
            Q, s = np.concatenate([Q, new]), np.concatenate([s, at])
            Q, s = Q[np.argsort(s)], np.sort(s)
            m = (s > a - 0.35) & (s < b + 0.35)
            Q[m, 2] = np.minimum(Q[m, 2], g['y'])
            w['p'] = np.round(Q, 2).tolist()


def _corners(Q, exz=0.12, ey=0.12):
    keep, st = {0, len(Q) - 1}, [(0, len(Q) - 1)]
    if np.hypot(*(Q[0, :2] - Q[-1, :2])) < 0.05 and len(Q) > 3:   # (a closed ring)
        m = int(np.hypot(*(Q[:, :2] - Q[0, :2]).T).argmax()); keep.add(m); st = [(0, m), (m, len(Q) - 1)]
    while st:
        i, j = st.pop()
        if j - i > 1:
            f = np.linspace(0, 1, j - i + 1)[1:-1, None]
            s = np.r_[0, np.cumsum(np.hypot(*np.diff(Q[i:j + 1, :2], axis=0).T))]
            f = (s / max(s[-1], 1e-6))[1:-1, None]
            e = np.abs(Q[i + 1:j] - Q[i] - (Q[j] - Q[i]) * f) / [exz, exz, ey, ey]
            m = int(e.max(1).argmax())
            if e[m].max() > 1:
                keep.add(i + 1 + m); st += [(i, i + 1 + m), (i + 1 + m, j)]
    return sorted(keep)


def main():
    import pickle
    import sys
    import laser25
    pts = Points(os.environ['LASER'])
    H = [h['fp'] for h in pickle.load(open(os.environ['PREPARED'], 'rb'))]
    tree = shapely.STRtree(H)
    want = set(sys.argv[1:])
    d = json.load(open(FILE)) if os.path.exists(FILE) and want else dict(source='swissSURFACE3D (c) swisstopo 2025, classified points; cells as in laser25.json', areas=[])
    old = {}
    for a in d['areas']:
        old.setdefault(a['of'], []).append(a)
    levels = {}
    for pl in PLACES:                                           # first all outlines: a wall ends at what stays a house
        name = pl['name']
        if want and name not in want:
            levels[name] = [Polygon(a['poly']) for a in old.get(name, [])]
            continue
        if 'poly' in pl:
            region, whole = Polygon(pl['poly']), True
        elif 'free' in pl:                                      # between houses
            region, whole = Point(pl['at']).buffer(pl['free']), False
            region = region.difference(shapely.union_all([H[int(k)] for k in tree.query(region)]).buffer(0.1))
            region = min(shapely.get_parts(region), key=lambda r: r.distance(Point(pl['at'])))
        else:
            hit = [H[int(k)] for k in tree.query(Point(pl['at']), predicate='dwithin', distance=0.5)]
            assert hit, f'no house at {name}'
            region, whole = max(hit, key=lambda f: f.area) if not pl.get('small') else min(hit, key=lambda f: f.area), bool(pl.get('whole'))
        for n in pl.get('not', []):
            region = region.difference(Polygon(n))
        region = max(shapely.get_parts(region.buffer(0)), key=lambda r: r.area) if not whole else region.buffer(0)
        q, c = pts.box(*(np.array(region.bounds) + [-1, -1, 1, 1]))
        levels[name] = parts(region, q, c, pl['at'] if 'at' in pl and not pl.get('all') else None, whole, pl.get('least', SMALL)) if not pl.get('one') else [region]
    takes = lambda pl: int(pl.get('house', 'poly' not in pl and 'free' not in pl))
    gone = shapely.union_all([p for pl in PLACES if takes(pl) for p in levels[pl['name']]]).buffer(0.3)     # (not the ground laid round a house, like the Plateforme 10)
    out = []
    for pl in PLACES:
        name = pl['name']
        if want and name not in want:
            out += old.get(name, [])
            continue
        for n, poly in enumerate(levels[name]):
            b = np.array(poly.bounds) + [-4, -4, 4, 4]
            q, c = pts.box(*b)
            near = [H[int(k)] for k in tree.query(shapely.box(*b))]
            stay = shapely.union_all(near).difference(gone).buffer(-0.3).buffer(0.3) if near and not pl.get('open') else Polygon()
            ring = [[round(float(x), 2), round(float(z), 2)] for x, z in poly.exterior.coords[:-1]]
            if pl.get('deck'):                                  # (filed as a roof although cars drive up from the street; without its parapet)
                c = np.where(np.isin(c, (ROOF, 26)) & (np.abs(q[:, 2] - np.median(q[(c == ROOF) & shapely.contains_xy(poly, q[:, 0], q[:, 1]), 2])) < 0.6), GROUND, c)
            g = q[c == GROUND]
            if 'level' in pl:                                   # (a bed under bushes, narrower than two cells: flat, at the height most of its points have)
                g = np.array([(x, z, pl['level']) for x in np.arange(b[0], b[2], CELL / 2) for z in np.arange(b[1], b[3], CELL / 2)])
            if pl.get('flat'):                                  # (a stair that a model draws: under it lies the floor)
                on, y = shapely.contains_xy(Polygon(pl['flat'][0]), g[:, 0], g[:, 1]), pl['flat'][1]
                g = np.where(on[:, None], np.c_[g[:, :2], np.full(len(g), y)], g)
            rec = laser25.measure(g, dict(name=name + (f'-{n + 1}' if n else ''), poly=ring))
            m = shapely.contains_xy(poly, q[:, 0], q[:, 1]) & (c == GROUND)
            W = [] if pl.get('nowalls') else walls(poly, q, c, stay)
            if pl.get('skip'):                                  # (the face of a model stands there)
                W = [w for w in W if (s := LineString([p[:2] for p in w['p']])).intersection(Polygon(pl['skip'])).length < 0.6 * s.length]
            if pl.get('cut'):                                   # (the end of a line where a wall stands already, a little further out)
                W = [w for w in (dict(w, p=[p for p in w['p'] if not Polygon(pl['cut']).contains(Point(p[:2]))]) for w in W) if len(w['p']) > 1]
            if pl.get('straight'):                              # (m: small bends of the outline along a straight face left out)
                for w in W:
                    line = LineString([p[:2] for p in w['p']]).simplify(pl['straight'])
                    w['p'] = [p for p in w['p'] if any(abs(p[0] - x) + abs(p[1] - z) < 1e-6 for x, z in line.coords)]
            W += [dict({'k': 'osm', '_': 'by hand'}, **(p if isinstance(p, dict) else {'p': p})) for p in pl.get('add', {}).get(str(n + 1), [])]     # (a gate in it, which the laser looks into)
            down_to_gates(W)
            for k, i, y in pl.get('foot', []) if not n else []:        # (a shaft a metre further out was taken for the foot)
                W[k]['p'][i] = [*W[k]['p'][i][:2], y, W[k]['p'][i][3]]
            if pl.get('house') and 'level' in pl:               # (a house goes from there up, whatever the laser filed as ground deep under it, or nothing)
                top = y50 = pl['level']
            else:
                top, y50 = round(float(np.percentile(q[m, 2], 95)), 2), round(float(np.median(q[m, 2])), 2)
            rec.update(of=name, why=pl['why'], house=takes(pl), top=top, y50=y50, m2=round(poly.area), walls=[{k: v for k, v in w.items() if k != '_'} for w in W])
            if pl.get('keep') and any(Polygon(k).intersects(poly) for k in pl['keep']):
                rec['keep'] = [k for k in pl['keep'] if Polygon(k).intersects(poly)]
            if pl.get('replaces') and not n:
                rec['replaces'] = pl['replaces']
            print(rec['name'], f"{poly.area:.0f} m2 at {rec['y50']}", '|', '; '.join(w['k'] + ('+rail ' if w.get('r') else ' ') + w['_'] for w in W))
            out.append(rec)
    d['areas'] = out
    with open(FILE, 'w') as f:
        f.write('{"source": ' + json.dumps(d['source']) + ', "areas": [\n' + ',\n'.join(json.dumps(a, separators=(',', ':')) for a in out) + '\n]}\n')
    print(len(out), 'areas', os.path.getsize(FILE), 'B')


if __name__ == '__main__':
    main()
