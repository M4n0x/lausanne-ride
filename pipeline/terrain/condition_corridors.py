#!/usr/bin/env python3
"""Corridor conditioning: remove DTM ledges / ramps along rideable ways.

swissALTI3D is a 2 m bare-earth DTM. Where a street runs along a retaining wall or a building line,
the 2 m cells straddle the wall, so the street gets steps (0.6-1.5 m) and short 30 %+ ramps that don't
exist. This step rewrites public/data/terrain/height.bin along every rideable way of roads.json:
robust slope-limited longitudinal profiles, junction-consistent, flat cross-sections blended back to
the DTM, a 2-D slope limit over the corridors, gentle smoothing of pedestrian areas. Lake cells,
terrain under decks, building interiors and points baked by other layers are left alone; next to walls
the street is raised rather than lowered. Method and constants: pipeline/terrain/README.md.

Input is always data-raw/terrain/height.orig.bin (copied from height.bin on the first run), so the
step is idempotent; after re-baking the heightfield delete height.orig.bin first.

  .venv/bin/python pipeline/terrain/condition_corridors.py      (CC_DEBUG=1: dump /tmp/cc_debug.pkl)
"""
import gzip, json, os, shutil, struct, sys, time
import numpy as np
from scipy import ndimage
import shapely
from shapely.geometry import LineString, Polygon

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'public', 'data', 'terrain')
RAW = os.path.join(ROOT, 'data-raw', 'terrain')
REPORT = os.path.join(ROOT, 'reports', 'terrain-fix')
ORIG = os.path.join(RAW, 'height.orig.bin')

SKIP_KINDS = {'elevator', 'platform', 'corridor', 'bus_stop'}
DS = 1.0            # profile sample spacing (m)
CORE_PAD = 0.5      # flat zone = half-width + this…
CORE_MIN = 2.2      # …but at least this: every vertex of the 2 m triangles under the centreline
BLEND = 3.5         # blend back to the DTM over this (m)
G_WAY, G_WAY_MAX, G_STEPS = 0.22, 0.28, 0.55
WALL_LOWER = 0.3    # lowering next to building walls always allowed…
WALL_LOWER_MAX = 1.5  # …and up to this where the buried wall foot (see wall_floor) allows it
REPAIR_PASSES = 0  # guarded vertex repair: +2 robot terrain spots on same snapshot, off
REPAIR_MAX = 1.0    # repair only nudges vertices this close to the way's profile
JUNC_TOL = 3.0     # junction merge only for ways within this of the merged height
NEED_MAX = 1.0      # raise a street profile at most this much to avoid lowering beside walls
WALL_MARGIN = 0.3
LAKE_PAD = 0.5
CROSS_MAX = 0.06
MAX_DEV = 2.0       # profile never further than this from the robust DTM profile
VALID_DEV = 2.5     # blend zone: a way's target further than this from the ground there is ignored
CORE_DEV = 4.0      # flat core: same, beyond this (another level: cliff, way over/under)…
MUST_DEV = 12.0     # …except the corners of the cells under the riding surface: always follow the way
UNDER_DECK = 2.0    # a deck this far above the ground is a bridge over something (ground may be shaped)
G_AREA = 0.15
BRIDGE_FLAT = 4.0   # m of street kept flush with a deck end
PIN_R0, PIN_R1 = 3.0, 7.0  # baked points (docks, spawns, landmarks): original ground within R0, blend to R1
LIP_MAX = 1.0       # max change of the 2-D slope-limit pass
EDGE_BREAK = 2.5    # 2-D pass: neighbours (2 m apart) differing by more than this are a wall, not smoothed
MIX_TOL = 0.6       # overlapping ways: only targets within this of the dominant one are averaged


# ----------------------------------------------------------------------------- grid helpers
class Grid:
    def __init__(self, meta, H):
        self.m = meta
        self.H = H  # float64 [rows, cols]
        self.cols, self.rows = meta['cols'], meta['rows']
        self.res, self.x0, self.z0 = meta['res'], meta['x0'], meta['z0']

    def height(self, x, z, H=None):
        """Triangle interpolation identical to src/core/heightfield.js getHeight."""
        H = self.H if H is None else H
        gx = np.clip((np.asarray(x, float) - self.x0) / self.res, 0, self.cols - 1)
        gz = np.clip((np.asarray(z, float) - self.z0) / self.res, 0, self.rows - 1)
        i = np.minimum(np.floor(gx).astype(int), self.cols - 2)
        j = np.minimum(np.floor(gz).astype(int), self.rows - 2)
        fx, fz = gx - i, gz - j
        hA, hB, hC, hD = H[j, i], H[j, i + 1], H[j + 1, i], H[j + 1, i + 1]
        lo = hA + (hB - hA) * fx + (hC - hA) * fz
        hi = hD + (hC - hD) * (1 - fx) + (hB - hD) * (1 - fz)
        return np.where(fx + fz <= 1, lo, hi)

    def nearest(self, x, z):
        i = np.clip(np.rint((np.asarray(x) - self.x0) / self.res).astype(int), 0, self.cols - 1)
        j = np.clip(np.rint((np.asarray(z) - self.z0) / self.res).astype(int), 0, self.rows - 1)
        return j, i

    def window(self, x0, z0, x1, z1):
        i0 = max(0, int(np.floor((x0 - self.x0) / self.res)))
        i1 = min(self.cols - 1, int(np.ceil((x1 - self.x0) / self.res)))
        j0 = max(0, int(np.floor((z0 - self.z0) / self.res)))
        j1 = min(self.rows - 1, int(np.ceil((z1 - self.z0) / self.res)))
        return j0, j1, i0, i1


def load_height():
    with open(os.path.join(OUT, 'meta.json')) as f:
        meta = json.load(f)
    os.makedirs(RAW, exist_ok=True)
    if not os.path.exists(ORIG):
        shutil.copyfile(os.path.join(OUT, 'height.bin'), ORIG)
        print('saved original bake ->', os.path.relpath(ORIG, ROOT))
    u = np.fromfile(ORIG, dtype='<u2').reshape(meta['rows'], meta['cols'])
    H = meta['offset'] + u.astype(np.float64) * meta['scale']
    return meta, H


def rasterize_window(grid, g):
    x0, z0, x1, z1 = g.bounds
    j0, j1, i0, i1 = grid.window(x0, z0, x1, z1)
    if j1 < j0 or i1 < i0:
        return None
    xs = grid.x0 + grid.res * np.arange(i0, i1 + 1)
    zs = grid.z0 + grid.res * np.arange(j0, j1 + 1)
    X, Z = np.meshgrid(xs, zs)
    return (slice(j0, j1 + 1), slice(i0, i1 + 1)), shapely.contains_xy(g, X, Z)


def rasterize(grid, geoms):
    """Boolean vertex mask of points inside any of the shapely geometries."""
    M = np.zeros((grid.rows, grid.cols), bool)
    for g in geoms:
        if g.is_empty:
            continue
        x0, z0, x1, z1 = g.bounds
        j0, j1, i0, i1 = grid.window(x0, z0, x1, z1)
        if j1 < j0 or i1 < i0:
            continue
        xs = grid.x0 + grid.res * np.arange(i0, i1 + 1)
        zs = grid.z0 + grid.res * np.arange(j0, j1 + 1)
        X, Z = np.meshgrid(xs, zs)
        M[j0:j1 + 1, i0:i1 + 1] |= shapely.contains_xy(g, X, Z)
    return M


def load_footprints():
    p = os.path.join(ROOT, 'public', 'data', 'buildings', 'footprints.bin.gz')
    buf = open(p, 'rb').read()
    if buf[:2] == b'\x1f\x8b':
        buf = gzip.decompress(buf)
    assert buf[:4] == b'CMF1'
    n = struct.unpack_from('<I', buf, 4)[0]
    o, polys = 8, []
    for _ in range(n):
        _bid, ymin, _ymax, cnt = struct.unpack_from('<IffI', buf, o)
        o += 16
        xy = np.frombuffer(buf, '<f4', 2 * cnt, o).reshape(-1, 2).astype(float)
        o += 8 * cnt
        if cnt >= 3:
            pg = Polygon(xy)
            if not pg.is_valid:
                pg = pg.buffer(0)
            polys.append((pg, ymin))
    return polys


# ----------------------------------------------------------------------------- 1-D profile helpers
def lipschitz_mid(p, g, ds):
    """(upper + lower) / 2 of the g-Lipschitz envelopes: g-Lipschitz, equal to p where p already is."""
    n = len(p)
    U, L = p.copy(), p.copy()
    step = g * ds
    for k in range(1, n):
        U[k] = min(U[k], U[k - 1] + step)
        L[k] = max(L[k], L[k - 1] - step)
    for k in range(n - 2, -1, -1):
        U[k] = min(U[k], U[k + 1] + step)
        L[k] = max(L[k], L[k + 1] - step)
    return 0.5 * (U + L)


def lipschitz_raise(p, g, ds):
    """Smallest g-Lipschitz function >= p."""
    L = p.copy()
    step = g * ds
    for k in range(1, len(L)):
        L[k] = max(L[k], L[k - 1] - step)
    for k in range(len(L) - 2, -1, -1):
        L[k] = max(L[k], L[k + 1] - step)
    return L


def lipschitz2d(T, M, G, res, max_change, iters=40, brk=EDGE_BREAK):
    """(U + L) / 2 of the g-Lipschitz envelopes of T over the 8-connected vertex graph of mask M.
    Graph edges whose ends differ by more than brk (a real wall between two levels) are cut."""
    U = np.where(M, T, np.inf); L = np.where(M, T, -np.inf)
    shifts = [(-1, 0, 1), (1, 0, 1), (0, -1, 1), (0, 1, 1), (-1, -1, 2 ** .5), (-1, 1, 2 ** .5), (1, -1, 2 ** .5), (1, 1, 2 ** .5)]

    def sh(A, dj, di, fill):
        out = np.full_like(A, fill)
        rs = slice(max(dj, 0), A.shape[0] + min(dj, 0)); rd = slice(max(-dj, 0), A.shape[0] + min(-dj, 0))
        cs = slice(max(di, 0), A.shape[1] + min(di, 0)); cd = slice(max(-di, 0), A.shape[1] + min(-di, 0))
        out[rd, cd] = A[rs, cs]
        return out
    Tm = np.where(M, T, np.nan)
    pre = []
    for dj, di, f in shifts:
        Gn = np.maximum(G, sh(G, dj, di, 0.0)) * res * f
        with np.errstate(invalid='ignore'):
            cut = ~(np.abs(sh(Tm, dj, di, np.nan) - Tm) <= brk * f)
        pre.append((dj, di, np.where(cut, np.inf, Gn)))
    for _ in range(iters):
        U0, L0 = U.copy(), L.copy()
        for dj, di, Gn in pre:
            U = np.minimum(U, sh(U, dj, di, np.inf) + Gn)
            L = np.maximum(L, sh(L, dj, di, -np.inf) - Gn)
        U = np.where(M, U, np.inf); L = np.where(M, L, -np.inf)
        if np.array_equal(U, U0) and np.array_equal(L, L0):
            break
    out = T.copy()
    mid = 0.5 * (U + L)
    out[M] = np.clip(mid[M], T[M] - max_change, T[M] + max_change)
    return out


def cell_corners(grid, W, cols):
    """Flat indices of the corners of all grid cells under the way's riding surface."""
    ss, x, z, _ = densify(W['pts'], 0.5)
    tx = np.gradient(x); tz = np.gradient(z)
    tl = np.hypot(tx, tz) + 1e-9
    nx, nz = -tz / tl, tx / tl
    hw = min(W['hw'], 2.0)
    u = np.linspace(-hw, hw, max(3, int(np.ceil(2 * hw / 0.5)) + 1))
    X = (x[:, None] + u[None, :] * nx[:, None]).ravel()
    Z = (z[:, None] + u[None, :] * nz[:, None]).ravel()
    gi = np.clip(np.floor((X - grid.x0) / grid.res).astype(int), 0, grid.cols - 2)
    gj = np.clip(np.floor((Z - grid.z0) / grid.res).astype(int), 0, grid.rows - 2)
    k = gj * cols + gi
    return np.unique(np.concatenate([k, k + 1, k + cols, k + cols + 1]))


def repair(grid, Hn, base, ways, fixable, low_ok, passes=2, lim=0.3, reach=2.5):
    cols = grid.cols
    Hf, B, F, LO = Hn.ravel(), base.ravel(), fixable.ravel(), low_ok.ravel()
    n = 0
    order = sorted(ways, key=lambda W: W['wk'])
    for _ in range(passes):
        for W in order:
            ds = 0.5 if W['steps'] else 1.0
            ss, x, z, _ = densify(W['pts'], ds)
            g = Grid(grid.m, Hn)
            d = np.abs(np.diff(g.height(x, z)))
            pp = np.interp(ss, W['ss'], W['p'])
            bad = np.nonzero((d > lim) & (np.abs(np.diff(pp)) <= lim * 0.8))[0]   # only where the profile itself is fine
            if not len(bad):
                continue
            sel = np.zeros(len(ss), bool)
            for k in bad:
                sel |= np.abs(ss - ss[k]) <= reach
            xs, zs, sv = x[sel], z[sel], ss[sel]
            tx = np.gradient(x)[sel]; tz = np.gradient(z)[sel]
            tl = np.hypot(tx, tz) + 1e-9
            nx, nz = -tz / tl, tx / tl
            hw = min(W['hw'], 2.0)
            u = np.linspace(-hw, hw, max(3, int(np.ceil(2 * hw / 0.5)) + 1))
            X = xs[:, None] + u[None, :] * nx[:, None]
            Z = zs[:, None] + u[None, :] * nz[:, None]
            S = np.repeat(sv[:, None], len(u), axis=1)
            U = np.repeat(u[None, :], len(sv), axis=0)
            gi = np.clip(np.floor((X - grid.x0) / grid.res).astype(int), 0, grid.cols - 2).ravel()
            gj = np.clip(np.floor((Z - grid.z0) / grid.res).astype(int), 0, grid.rows - 2).ravel()
            k0 = gj * cols + gi
            ks = np.concatenate([k0, k0 + 1, k0 + cols, k0 + cols + 1])
            Ss = np.tile(S.ravel(), 4); Us = np.tile(U.ravel(), 4)
            ks, first = np.unique(ks, return_index=True)
            Ss, Us = Ss[first], Us[first]
            tgt = np.interp(Ss, W['ss'], W['p']) + np.interp(Ss, W['ss'], W['c']) * Us
            ok = F[ks] & (np.abs(tgt - B[ks]) <= MUST_DEV) & (np.abs(tgt - Hf[ks]) <= REPAIR_MAX)
            ks, tgt = ks[ok], np.maximum(tgt[ok], LO[ks[ok]])
            if not len(ks):
                continue
            old = Hf[ks].copy()
            before = d.max()
            Hf[ks] = tgt
            after = np.abs(np.diff(g.height(x, z))).max()
            if after < before - 0.05:
                n += len(ks)
            else:
                Hf[ks] = old
    return n


def densify(pts, ds):
    seg = np.hypot(*np.diff(pts, axis=0).T)
    s = np.concatenate([[0], np.cumsum(seg)])
    total = s[-1]
    n = max(2, int(np.ceil(total / ds)) + 1)
    ss = np.linspace(0, total, n)
    x = np.interp(ss, s, pts[:, 0])
    z = np.interp(ss, s, pts[:, 1])
    return ss, x, z, s


# ----------------------------------------------------------------------------- main
def main():
    t0 = time.time()
    meta, H0 = load_height()
    grid = Grid(meta, H0)
    lake = meta['lakeLevel']
    rows, cols = H0.shape
    with open(os.path.join(ROOT, 'public', 'data', 'roads', 'roads.json')) as f:
        roads = json.load(f)
    with open(os.path.join(ROOT, 'public', 'data', 'roads', 'bridges.json')) as f:
        bridges = json.load(f)

    # --- frozen masks
    lake_m = H0 <= lake + LAKE_PAD
    # bridge decks: footprint (+0.25 m) and the lowest deck height over each vertex
    deck_m = np.zeros((rows, cols), bool)
    deck_y = np.full((rows, cols), np.inf)
    for d in bridges['decks']:
        a = np.asarray(d['pts'], float)
        if len(a) < 2:
            continue
        for k in range(len(a) - 1):
            w = float(max(a[k, 3], a[k + 1, 3])) if a.shape[1] > 3 else 6.0
            seg = LineString(a[k:k + 2, :2])
            if seg.length < 1e-6:
                continue
            g = seg.buffer(w / 2 + 0.25, cap_style='flat')
            m = rasterize_window(grid, g)
            if m is None:
                continue
            sl, inn = m
            deck_m[sl] |= inn
            deck_y[sl] = np.where(inn, np.minimum(deck_y[sl], min(a[k, 2], a[k + 1, 2])), deck_y[sl])
    fps = load_footprints()
    bld_m = rasterize(grid, [pg for pg, _ in fps])
    # Lowest ground allowed next to a wall. pipeline/buildings buries wall feet to (lowest terrain under
    # the footprint) - 1.5 m and stores yMin = that terrain min - 2 m, so the ground may come down to
    # yMin + 2 - 1.5 + margin without opening a gap; never more than WALL_LOWER_MAX below the DTM.
    wall_floor = np.full((rows, cols), -np.inf)
    for pg, ymin in fps:
        g = pg.buffer(grid.res * 1.5)
        x0, z0, x1, z1 = g.bounds
        j0, j1, i0, i1 = grid.window(x0, z0, x1, z1)
        if j1 < j0 or i1 < i0:
            continue
        xs = grid.x0 + grid.res * np.arange(i0, i1 + 1)
        zs = grid.z0 + grid.res * np.arange(j0, j1 + 1)
        X, Z = np.meshgrid(xs, zs)
        inn = shapely.contains_xy(g, X, Z)
        sl = (slice(j0, j1 + 1), slice(i0, i1 + 1))
        wall_floor[sl] = np.where(inn, np.maximum(wall_floor[sl], ymin + 2.0 - 1.5 + WALL_MARGIN), wall_floor[sl])
    out_nb = ndimage.binary_dilation(~bld_m, structure=np.ones((3, 3), bool))
    bld_edge = bld_m & out_nb        # first ring of vertices inside a footprint (their triangles carry the street)
    near_wall = (ndimage.binary_dilation(bld_m, iterations=1) & ~bld_m) | bld_edge
    frozen = lake_m | deck_m | (bld_m & ~bld_edge)
    # outside, next to a wall: down to the buried wall foot, at most WALL_LOWER_MAX; inside the footprint's
    # first ring (hidden by the walls): down to the buried wall foot
    outside_wall = near_wall & ~bld_m
    low_ok = np.where(outside_wall, np.maximum(H0 - WALL_LOWER_MAX, np.minimum(wall_floor, H0 - WALL_LOWER)), -np.inf)
    low_ok = np.where(bld_edge, np.minimum(wall_floor, H0), low_ok)
    print(f'masks: lake {lake_m.sum()} deck {deck_m.sum()} building {bld_m.sum()} nearWall {near_wall.sum()} '
          f'({time.time() - t0:.1f}s)')

    # --- 1. pedestrian areas
    base = H0.copy()
    area_geoms = []
    for w in roads['ways']:
        if w.get('area') and not w.get('bridge') and not w.get('tunnel') and not w.get('indoor'):
            pts = np.asarray(w['pts'], float).reshape(-1, 2)
            if len(pts) >= 4:
                pg = Polygon(pts)
                if not pg.is_valid:
                    pg = pg.buffer(0)
                area_geoms.append(pg)
    area_m = rasterize(grid, area_geoms)
    S = ndimage.gaussian_filter(ndimage.median_filter(H0, size=5, mode='nearest'), 1.0, mode='nearest')
    S = np.clip(S, H0 - 1.0, H0 + 1.0)
    dist_out = ndimage.distance_transform_edt(~area_m) * grid.res  # 0 inside
    wa = np.clip(1 - dist_out / BLEND, 0, 1)
    wa = wa * wa * (3 - 2 * wa)
    wa[frozen] = 0
    base = H0 + wa * (S - H0)
    print(f'areas: {len(area_geoms)} polygons, {area_m.sum()} cells ({time.time() - t0:.1f}s)')
    gb = Grid(meta, base)

    # --- 2. per-way profiles
    bridge_node_y = {}
    for w in roads['ways']:
        if w.get('ys'):
            for nid, y in zip(w['nodes'], w['ys']):
                bridge_node_y[nid] = y
    ways = []
    skipped = {}
    for w in roads['ways']:
        why = None
        if w.get('bridge'): why = 'bridge'
        elif w.get('tunnel'): why = 'tunnel'
        elif w.get('indoor'): why = 'indoor'
        elif w.get('ys'): why = 'deck'
        elif w['kind'] in SKIP_KINDS: why = 'kind'
        elif w.get('area'): why = 'area'
        if why:
            skipped[why] = skipped.get(why, 0) + 1
            continue
        pts = np.asarray(w['pts'], float).reshape(-1, 2)
        keep = np.concatenate([[True], np.hypot(*np.diff(pts, axis=0).T) > 1e-3])
        pts = pts[keep]
        nodes = [n for n, k in zip(w['nodes'], keep) if k]
        if len(pts) < 2:
            continue
        ss, x, z, snode = densify(pts, DS)
        if ss[-1] < 0.5:
            continue
        jj, ii = grid.nearest(x, z)
        on_deck = (deck_m & (H0 >= deck_y - UNDER_DECK))[jj, ii]
        if w.get('layer', 0) > 0 and on_deck.mean() > 0.3:
            skipped['deck'] = skipped.get('deck', 0) + 1
            continue
        steps = w['kind'] == 'steps' or bool(w.get('steps'))
        hw = max(0.75, float(w.get('width') or 2.0) / 2)
        # tangents / normals
        tx = np.gradient(x); tz = np.gradient(z)
        tl = np.hypot(tx, tz) + 1e-9
        tx /= tl; tz /= tl
        nx, nz = -tz, tx
        nu = max(3, int(np.ceil(2 * hw / 1.0)) + 1)
        u = np.linspace(-hw, hw, nu)
        X = x[:, None] + u[None, :] * nx[:, None]
        Z = z[:, None] + u[None, :] * nz[:, None]
        D = gb.height(X, Z)
        jx, ix = grid.nearest(X, Z)
        # lake / harbour cells beside a quay are not part of the walking surface
        Dm = np.where(lake_m[jx, ix], np.nan, D)
        allw = np.all(np.isnan(Dm), axis=1)
        Dm[allw] = D[allw]
        d = np.nanmedian(Dm, axis=1)
        D = np.where(np.isnan(Dm), d[:, None], Dm)
        # cross-fall: least-squares slope across the corridor, clamped
        uc = u - u.mean()
        c = ((D - D.mean(axis=1, keepdims=True)) * uc).sum(axis=1) / max((uc * uc).sum(), 1e-9)
        c = np.clip(ndimage.gaussian_filter1d(c, 3, mode='nearest'), -CROSS_MAX, CROSS_MAX)
        if len(d) >= 5:
            p = ndimage.median_filter(d, size=5, mode='nearest')
        else:
            p = d.copy()
        p = ndimage.gaussian_filter1d(p, 2.0 / DS, mode='nearest')
        dref = p.copy()
        if steps:
            g = G_STEPS
        else:
            # keep real sustained hills: grade over 20 m windows (robust: from the smoothed profile)
            win = int(20 / DS)
            if len(p) > win:
                sustained = np.max(np.abs(p[win:] - p[:-win])) / (win * DS)
            else:
                sustained = abs(p[-1] - p[0]) / max(ss[-1], 1e-6)
            g = float(np.clip(sustained * 1.05, G_WAY, G_WAY_MAX))
        p = lipschitz_mid(p, g, DS)
        # next to building walls: never lower the street > WALL_LOWER -> raise the profile
        nw = outside_wall[jx, ix]
        need = np.where(nw, low_ok[jx, ix] - c[:, None] * u[None, :], -np.inf).max(axis=1)
        need = np.where(need > dref + NEED_MAX, -np.inf, need)   # a wall top, not a street level
        if np.any(need > p):
            p = lipschitz_raise(np.maximum(p, need), g, DS)
        p = np.clip(p, dref - MAX_DEV, dref + MAX_DEV)
        # anchors: frozen centreline cells keep the original DTM
        resting = deck_m & (H0 >= deck_y - UNDER_DECK)
        fr = (resting | (bld_m & ~bld_edge))[jj, ii]
        ways.append(dict(id=w['id'], kind=w['kind'], steps=steps, hw=hw, pts=pts, nodes=nodes, snode=snode,
                         ss=ss, x=x, z=z, p=p, c=c, g=g, frozen=fr, d0=grid.height(x, z),
                         wk=1.0 + float(w.get('width') or 2.0), need=need, dref=dref))
    print(f'profiles: {len(ways)} ways, skipped {skipped} ({time.time() - t0:.1f}s)')

    # --- 3. junction consistency + anchors
    for it in range(3):
        node_acc = {}
        for wi, W in enumerate(ways):
            for nid, sn in zip(W['nodes'], W['snode']):
                v = float(np.interp(sn, W['ss'], W['p']))
                a = node_acc.setdefault(nid, [0.0, 0.0, 0])
                a[0] += W['wk'] * v; a[1] += W['wk']; a[2] += 1
        # (deck-end nodes are not merged: each way meeting a deck either rides onto it or passes below)
        node_h = {n: a[0] / a[1] for n, a in node_acc.items() if a[2] >= 2 and n not in bridge_node_y}
        for W in ways:
            cs, cv = [], []
            for nid, sn in zip(W['nodes'], W['snode']):
                if nid in node_h:
                    r = node_h[nid] - float(np.interp(sn, W['ss'], W['p']))
                    if abs(r) <= JUNC_TOL:   # larger: ways meeting at different levels (stairs, walls)
                        cs.append(sn); cv.append(r)
            fr = W['frozen']
            if fr.any():
                cs.extend(W['ss'][fr]); cv.extend((W['d0'] - W['p'])[fr])
            # street at a deck end: flush with the deck for BRIDGE_FLAT m (no kerb onto the bridge)
            for nid, sn in zip(W['nodes'], W['snode']):
                if nid in bridge_node_y and abs(bridge_node_y[nid] - float(np.interp(sn, W['ss'], W['dref']))) < 2.5:
                    near = np.abs(W['ss'] - sn) <= BRIDGE_FLAT
                    cs.extend(W['ss'][near]); cv.extend(bridge_node_y[nid] - W['p'][near])
            if not cs:
                continue
            o = np.argsort(cs, kind='stable')
            cs = np.asarray(cs)[o]; cv = np.asarray(cv)[o]
            W['p'] = W['p'] + np.interp(W['ss'], cs, cv)
            if it < 2:
                W['p'] = lipschitz_mid(W['p'], W['g'], DS)
                if np.any(W['need'] > W['p']):
                    W['p'] = lipschitz_raise(np.maximum(W['p'], W['need']), W['g'], DS)
            W['p'] = np.clip(W['p'], W['dref'] - MAX_DEV, W['dref'] + MAX_DEV)
    print(f'junctions: {len(node_h)} shared nodes ({time.time() - t0:.1f}s)')

    # --- 4. splat cross-sections
    # Pass 1: per way, the vertices within reach, their blend weight and target height.
    # Pass 2: per vertex, the dominant way (max weight × width) sets the level; ways whose target
    # differs by more than MIX_TOL (crossing at another level, e.g. stairs passing under) are ignored,
    # the rest are width-weighted averaged.
    splats = []
    release = np.zeros(rows * cols, bool)
    riding = np.zeros(rows * cols, bool)
    claim = np.zeros(rows * cols, bool)
    best = np.full(rows * cols, -np.inf); bestT = np.zeros(rows * cols); bestG = np.zeros(rows * cols)
    for W in ways:
        core = max(W['hw'] + CORE_PAD, CORE_MIN)
        R = core + BLEND
        x, z = W['x'], W['z']
        j0, j1, i0, i1 = grid.window(x.min() - R, z.min() - R, x.max() + R, z.max() + R)
        if j1 < j0 or i1 < i0:
            continue
        shp = (j1 - j0 + 1, i1 - i0 + 1)
        dist = np.full(shp, np.inf); sv = np.zeros(shp); uv = np.zeros(shp)
        pts, sn = W['pts'], W['snode']
        for k in range(len(pts) - 1):
            ax, az = pts[k]; bx, bz = pts[k + 1]
            L = sn[k + 1] - sn[k]
            if L <= 0:
                continue
            a0, a1, b0, b1 = grid.window(min(ax, bx) - R, min(az, bz) - R, max(ax, bx) + R, max(az, bz) + R)
            a0, a1, b0, b1 = max(a0, j0), min(a1, j1), max(b0, i0), min(b1, i1)
            if a1 < a0 or b1 < b0:
                continue
            xs = grid.x0 + grid.res * np.arange(b0, b1 + 1)
            zs = grid.z0 + grid.res * np.arange(a0, a1 + 1)
            Xv, Zv = np.meshgrid(xs, zs)
            dx, dz = (bx - ax) / L, (bz - az) / L
            t = np.clip((Xv - ax) * dx + (Zv - az) * dz, 0, L)
            px, pz = ax + t * dx, az + t * dz
            dd = np.hypot(Xv - px, Zv - pz)
            side = (Xv - ax) * (-dz) + (Zv - az) * dx
            sl = (slice(a0 - j0, a1 - j0 + 1), slice(b0 - i0, b1 - i0 + 1))
            better = dd < dist[sl]
            dist[sl] = np.where(better, dd, dist[sl])
            sv[sl] = np.where(better, sn[k] + t, sv[sl])
            uv[sl] = np.where(better, side, uv[sl])
        m = dist <= R
        if not m.any():
            continue
        r = (dist[m] - core) / BLEND
        wgt = np.clip(1 - r, 0, 1)
        wgt = wgt * wgt * (3 - 2 * wgt)
        uc = np.clip(uv[m], -core, core)
        tgt = np.interp(sv[m], W['ss'], W['p']) + np.interp(sv[m], W['ss'], W['c']) * uc
        jj, ii = np.nonzero(m)
        flat = (jj + j0) * cols + (ii + i0)
        # a target far from the ground here belongs to another level (cliff edge, crossing over/under)
        # (looser under the flat core: the triangles carrying the centreline must follow the way)
        dev = np.abs(tgt - base.ravel()[flat])
        # the corners of every grid cell the riding surface (centreline ± min(hw, 2 m)) crosses carry
        # the bike: they always follow the way (flat weight, any level difference up to MUST_DEV)
        must = np.isin(flat, cell_corners(grid, W, cols))
        wgt = np.where(must, 1.0, wgt)
        # a way passing well below a deck may reshape the ground under it (its own riding cells)
        on_d = must & deck_m.ravel()[flat]
        under = on_d & (tgt < deck_y.ravel()[flat] - UNDER_DECK)
        release[flat[under]] = True
        claim[flat[on_d & (np.abs(tgt - deck_y.ravel()[flat]) < 1.5)]] = True   # a way meets the deck here
        riding[flat[must]] = True
        okv = (dev <= VALID_DEV) | ((wgt >= 0.999) & (dev <= CORE_DEV)) | (must & (dev <= MUST_DEV))
        flat, wgt, tgt, dev = flat[okv], wgt[okv], tgt[okv], dev[okv]
        # dominant way: the one whose edge (centreline distance - half-width) is nearest; a
        # sidewalk below a street wall keeps its own level on its side of the wall
        edge = dist[m][okv] - W['hw']
        dom = 100.0 - edge + 1e-3 * W['wk']
        upd = dom > best[flat]
        best[flat[upd]] = dom[upd]; bestT[flat[upd]] = tgt[upd]; bestG[flat[upd]] = W['g']
        splats.append((flat, wgt, tgt, W['wk']))
    Wsum = np.zeros(rows * cols); Tsum = np.zeros(rows * cols); Wmax = np.zeros(rows * cols)
    for flat, wgt, tgt, wk in splats:
        ok = np.abs(tgt - bestT[flat]) <= MIX_TOL
        f, wg, tg = flat[ok], wgt[ok], tgt[ok]
        np.add.at(Wsum, f, wg * wk); np.add.at(Tsum, f, wg * wk * tg)
        np.maximum.at(Wmax, f, wg)
    Wsum = Wsum.reshape(rows, cols); Tsum = Tsum.reshape(rows, cols); Wmax = Wmax.reshape(rows, cols)
    T = np.where(Wsum > 0, Tsum / np.maximum(Wsum, 1e-12), base)
    # 2-D slope limit on the target field: where neighbouring ways disagree (sidewalk vs street
    # profiles, junction corners) the grid can still step; (U + L) / 2 of the geodesic g-Lipschitz
    # envelopes over the corridor vertices removes those, limited to ±LIP_MAX so real walls between
    # ways at different levels stay walls.
    release &= ~claim
    frozen = frozen & ~release.reshape(rows, cols)
    # pedestrian areas join the slope-limit pass (gentle grade)
    Wmax = np.maximum(Wmax, np.where(area_m & ~frozen, 1.0, 0.0))
    bestG = np.where(area_m.ravel() & (bestG == 0), G_AREA, bestG)
    M = (Wmax >= 0.999) & ~frozen
    bg = bestG.reshape(rows, cols)
    G = np.where(M, np.where(bg > 0, bg, G_AREA), 0.0)
    T = lipschitz2d(T, M, G, grid.res, LIP_MAX)
    Hn = base + Wmax * (T - base)
    print(f'splat ({time.time() - t0:.1f}s)')

    # --- 5. constraints
    Hn = np.maximum(Hn, low_ok)
    # inside a footprint: only the first ring of vertices, and only where they carry a way's riding cells
    Hn = np.where(bld_edge & ~riding.reshape(rows, cols), H0, Hn)
    Hn = np.where(~lake_m, np.maximum(Hn, lake + LAKE_PAD + 0.01), Hn)
    Hn[frozen] = H0[frozen]

    # --- 6. repair: where a way's realised centreline still steps > 0.3 m (two levels meeting in one
    # 2 m cell, a neighbour's blend), set the corners of its riding cells there to its own profile.
    # Narrow / minor ways first, so wider streets win where they share cells.
    fixable = ~(frozen | lake_m)
    nrep = repair(grid, Hn, base, ways, fixable, low_ok, passes=REPAIR_PASSES)
    print(f'repair: {nrep} vertex updates ({time.time() - t0:.1f}s)')

    # --- pins: points other layers baked from the original heightfield keep it (docks y, dock spawn +
    # the 20 m start line, landmark y); original within PIN_R0, smooth blend out to PIN_R1
    pins = []
    with open(os.path.join(ROOT, 'public', 'data', 'docks', 'docks.json')) as f:
        for d in json.load(f)['docks']:
            pins.append((d['x'], d['z']))
            sp = d.get('spawn')
            if sp:
                pins.append((sp['x'], sp['z']))
                for t in (10.0, 20.0):
                    pins.append((sp['x'] + np.sin(sp['heading']) * t, sp['z'] - np.cos(sp['heading']) * t))
    with open(os.path.join(ROOT, 'public', 'data', 'landmarks', 'landmarks.json')) as f:
        for l in json.load(f)['landmarks']:
            pins.append((l['x'], l['z']))
    pin_w = np.zeros((rows, cols))
    for px, pz in pins:
        j0, j1, i0, i1 = grid.window(px - PIN_R1, pz - PIN_R1, px + PIN_R1, pz + PIN_R1)
        if j1 < j0 or i1 < i0:
            continue
        xs = grid.x0 + grid.res * np.arange(i0, i1 + 1)
        zs = grid.z0 + grid.res * np.arange(j0, j1 + 1)
        X, Z = np.meshgrid(xs, zs)
        r = np.hypot(X - px, Z - pz)
        w = np.clip((PIN_R1 - r) / (PIN_R1 - PIN_R0), 0, 1)
        w = w * w * (3 - 2 * w)
        sl = (slice(j0, j1 + 1), slice(i0, i1 + 1))
        pin_w[sl] = np.maximum(pin_w[sl], w)
    Hn = Hn + pin_w * (H0 - Hn)

    # --- write
    q = np.clip(np.round((Hn - meta['offset']) / meta['scale']), 0, 65535).astype('<u2')
    q.tofile(os.path.join(OUT, 'height.bin'))
    Hq = meta['offset'] + q.astype(np.float64) * meta['scale']
    meta['min'] = float(Hq.min()); meta['max'] = float(Hq.max())
    meta['corridors'] = {'step': 'pipeline/terrain/condition_corridors.py', 'ways': len(ways),
                         'cellsChanged': int((np.abs(Hq - H0) >= 0.01).sum())}
    # keep fields other pipeline steps added to the live meta (e.g. `encoded`)
    live = os.path.join(OUT, 'meta.json')
    if os.path.exists(live):
        with open(live) as f:
            prev = json.load(f)
        for k, v in prev.items():
            if k not in meta:
                meta[k] = v
    with open(live, 'w') as f:
        json.dump(meta, f, indent=1)
    enc = os.path.join(ROOT, 'pipeline', 'terrain', 'encode_height.mjs')
    if os.path.exists(enc):
        import subprocess
        if subprocess.run(['node', enc], cwd=ROOT).returncode != 0:
            print('WARNING: encode_height.mjs failed; re-run it by hand', file=sys.stderr)

    # --- report: max centreline steps before / after
    gq = Grid(meta, Hq)
    rep = {'ways': len(ways), 'skipped': skipped, 'cellsChanged': meta['corridors']['cellsChanged'],
           'maxRaise': float((Hq - H0).max()), 'maxLower': float((H0 - Hq).max()),
           'lakeChanged': int((np.abs(Hq - H0)[lake_m] > 0.005).sum()),
           'frozenChanged': int((np.abs(Hq - H0)[frozen] > 0.005).sum()),
           'releasedUnderDeck': int(release.sum()),
           'buildingInteriorChanged': int((np.abs(Hq - H0)[bld_m] > 0.005).sum())}
    worst = []
    over = {'before': 0, 'after': 0}
    hist = {'samples': 0, 'samples>0.3 before': 0, 'samples>0.3 after': 0, 'samples>0.6 before': 0, 'samples>0.6 after': 0}
    # a sample pair is 'free' if no vertex of the cells around it is frozen
    fr_cell = ndimage.binary_dilation(frozen, structure=np.ones((3, 3), bool))
    for W in ways:
        sp = 0.5 if W['steps'] else 1.0
        ss, x, z, _ = densify(W['pts'], sp)
        jj, ii = grid.nearest(x, z)
        inside = (x > grid.x0 + 2) & (x < grid.x0 + grid.res * (grid.cols - 1) - 2) & \
                 (z > grid.z0 + 2) & (z < grid.z0 + grid.res * (grid.rows - 1) - 2)
        ok = inside[1:] & inside[:-1] & ~(fr_cell[jj, ii][1:] | fr_cell[jj, ii][:-1])
        b = np.abs(np.diff(grid.height(x, z)))[ok]
        a = np.abs(np.diff(gq.height(x, z)))[ok]
        if len(a) == 0:
            continue
        over['before'] += int((b > 0.3).any()); over['after'] += int((a > 0.3).any())
        for lim in (0.3, 0.6):
            hist[f'samples>{lim} before'] += int((b > lim).sum()); hist[f'samples>{lim} after'] += int((a > lim).sum())
        hist['samples'] += len(a)
        k = int(np.argmax(a)) if len(a) else 0
        worst.append((float(a.max()), float(b.max()), W['id'], W['kind']))
    worst.sort(reverse=True)
    rep['waysWithStepOver0.3'] = over
    rep['centrelineSteps'] = hist
    rep['worstAfter'] = [dict(step=round(a, 3), before=round(b, 3), id=i, kind=k) for a, b, i, k in worst[:40]]
    rep['seconds'] = round(time.time() - t0, 1)
    if os.environ.get('CC_DEBUG'):
        import pickle
        with open('/tmp/cc_debug.pkl', 'wb') as f:
            pickle.dump(dict(ways=ways, H0=H0, Hq=Hq, base=base, frozen=frozen, near_wall=near_wall,
                             deck=deck_m, bld=bld_m, lake=lake_m, Wmax=Wmax, T=T, meta=meta), f)
    os.makedirs(REPORT, exist_ok=True)
    with open(os.path.join(REPORT, 'condition.json'), 'w') as f:
        json.dump(rep, f, indent=1)
    print(json.dumps({k: v for k, v in rep.items() if k != 'worstAfter'}, indent=1))
    print('worst:', rep['worstAfter'][:12])


if __name__ == '__main__':
    sys.exit(main())
