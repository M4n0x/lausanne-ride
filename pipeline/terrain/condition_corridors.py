#!/usr/bin/env python3
"""Corridor conditioning: remove DTM ledges / ramps along rideable ways.

swissALTI3D is a 2 m bare-earth DTM. Where a street runs along a retaining wall or a building line,
the 2 m cells straddle the wall, so the street gets steps (0.6-1.5 m) and short 30 %+ ramps that don't
exist. This step rewrites public/data/terrain/height.bin along every rideable way of roads.json:
robust slope-limited longitudinal profiles, junction-consistent, flat cross-sections blended back to
the DTM, a 2-D slope limit over the corridors, plane-fitted pedestrian areas, then a surface polish
(surface_polish.py: stair ramps, the cathedral terrace, smoothing of the free cells, despike). Lake cells,
terrain under decks, building interiors and points baked by other layers are left alone; next to walls
the street is raised rather than lowered. Method and constants: pipeline/terrain/README.md.

Input is always data-raw/terrain/height.orig.bin (copied from height.bin on the first run), so the
step is idempotent; after re-baking the heightfield delete height.orig.bin first.

  .venv/bin/python pipeline/terrain/condition_corridors.py      (CC_DEBUG=1: dump /tmp/cc_debug.pkl)
"""
import gzip, json, math, os, shutil, struct, sys, time
import numpy as np
from scipy import ndimage
import shapely
from shapely.geometry import LineString, Point, Polygon

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import surface_polish as polish  # noqa: E402
import ground25  # noqa: E402
import joints  # noqa: E402
import laser25  # noqa: E402
import shafts  # noqa: E402
import survey_fixes  # noqa: E402
from mouths import CLIMB, mouth_line, portals, tunnel_mouths  # noqa: E402
from surface import around, bare, surface  # noqa: E402
from fixed_walls import FixedWalls  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'pipeline', 'roads'))
import street as sections  # noqa: E402  (kerbs and pavements as surveyed)
sys.path.append(os.path.join(ROOT, 'pipeline', 'walls'))
from north import GRADES as STEEP  # noqa: E402  (trails with a limit of their own, w19)
sys.path.append(os.path.join(ROOT, 'pipeline', 'trees'))
from trees_file import stems  # noqa: E402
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
G_TRAIL, TRAILS = 0.5, {'footway', 'path', 'track', 'bridleway', 'cycleway'}   # trails take the slope they have over TRAIL_WIN m (w19, trail_grade)
TRAIL_WIN = 8.0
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
LEAD_TOL = 0.15     # m: w18, a vertex on a surveyed street that lies this close to the street's level belongs to it (lipschitz2d lead)
BAND_DEV = 2.5      # w18, a surveyed street: the corners of the cells under its carriageway and pavements, up to this far off
MUST_DEV = 12.0     # …except the corners of the cells under the riding surface: always follow the way
UNDER_DECK = 2.0    # a deck this far above the ground is a bridge over something (ground may be shaped)
G_AREA = 0.15
BRIDGE_FLAT = 4.0   # m of street kept flush with a deck end
WALL_RING = 2       # building feet: vertices this many cells inside a footprint follow the pavement outside
WALL_RISE = 0.3     # ...rising this much per cell inwards
WALL_MOUND, WALL_TRENCH, WALL_CLIFF = 0.5, 1.0, 3.0   # ...where the DTM there stands this far above / below that
CARVE_CLEAR = 2.5   # Wave 8: ground within this of the deck above it is DTM fill stuffed under a bridge
CARVE_SLOPE = 3.0   # retaining slope (m/m) down from abutments and ground meeting the deck
CARVE_SLOPE_WAY = 1.0   # ...within two cells of a way's riding surface
CARVE_GUARD = 4.0   # ground kept within this of deck ends and railing gaps (riders leave the deck there)
EXACT_GUARD = 2.0   # ...of a surveyed deck: its railings run up to the street
CARVE_DRIFT = 2     # cells kept around the riding cells of ground ways at deck level
PIN_R0, PIN_R1 = 3.0, 7.0  # baked points (docks, spawns, landmarks): original ground within R0, blend to R1
LIP_MAX = 1.0       # max change of the 2-D slope-limit pass
LIP_REACH = 5       # cells: ...and only this close to a step between two ways (w14: with no limit the lower street under a
# retaining wall pulled the upper one 1 m down for up to 36 m around, 11 000 street cells; Rue du Grand-Pont)
EDGE_BREAK = 2.5    # 2-D pass: neighbours (2 m apart) differing by more than this are a wall, not smoothed
# ...and much less between a street and another way: at 2.5 m, a street beside a way 1-2.5 m lower (a ramp, a terrace)
# was pulled up to 1 m off its own level, and carried that along (w15: 3.1 km of street > 0.5 m off the survey, 1.4 km
# now). Two paths still share the difference: they lie too close for the 2 m grid, one of them would step.
WAY_BREAK = 1.0
SURVEY_TOL = 0.08    # m: the ways' ground lies at most this far over the highest / under the lowest surface around it (to_survey)
SURVEY_KNOWN = 0.25  # m: ...where the bare-earth survey agrees with that surface within this
SURVEY_EASE = 0.06   # m/m: the correction fades out like this
SURVEY_MOST = 1.5    # m: what is further off lies across a wall from the way that rides over it
SURVEY_SAME = 0.6    # m: ...over neighbours (2 m apart) that differ by no more than this
LINE_PULL = 1.0     # m: so much nearer a path counts at the corners of the triangles its centre line runs over (the
# stairs beside it took them, and the path had a step in it)
AREA_RES = 0.35     # pedestrian areas: smoothed residual from the fitted surface bounded to this
AREA_DEV = 3.0      # …and cells further than this from it are another level, left alone
STEP_WITHIN, STEP_ALL = 1.4, 2.0   # m: least rise of a wall in the bare-earth survey, within a metre and in all (step_edges)
SMOOTH_ITERS = 12   # free cells between corridors / footprints: neighbour-average iterations
SMOOTH_REACH = 4    # cells: smoothing domain = touched cells dilated by this
SMOOTH_BRK = 4.0    # neighbours further apart than this are another level (not averaged)
CHANGE_ITERS, CHANGE_BRK = 4, 1.0   # the same for what the steps before changed, and m: a change this much bigger beside it belongs to another level
OPEN_TOL = 0.25     # m: the 2021 and the 2025 survey agree within this: open ground, as it is
SMOOTH_MAX = 3.0    # smoothing moves a cell at most this far
SPIKE_TAU = 0.35    # single cells / 1-2 cell ridges standing out by more than this are flattened
TERRACE_LEVEL_BAND = 0.6
RAMP_CORE = 2.5     # ramps (stairs): flat cross-section this far from the chain…
RAMP_BLEND = 3.0    # …blended to the surroundings over this
RAMP_SIGMA = 2.5    # longitudinal smoothing of the monotone profile (m)
TERRACE_REACH = 10.0  # terrace platform: cells within this of the retaining wall line
# Escaliers du Marché, from the passage under Rue Pierre-Viret up to the cathedral. (name, ways, landmark on it, levels). Levels (w17):
# (x, z, y) along the line, where the bare-earth survey knows nothing: under the stairs' roofs it only joins what lies beside them (the landing at
# the passage rose 1.5 m and the street over it sank to that). Read off the laser points of 2025, which reach in under the roofs' edges. The
# flights lie in openings of the ground (w19, pipeline/stairs/ground.py: each side at its own level); this keeps the landings between them
RAMPS = [
    ('escaliers-du-marche-haut', [302056840, 5119057, 302056842, 302056843, 23395583, 1493604434, 1493604429], None,
     [(26.1, -915.4, 509.7), (27.1, -917.1, 511.2), (29.3, -920.8, 513.62), (31.1, -920.6, 513.78), (32.3, -921.9, 513.95), (34.6, -924.3, 516.45), (35.4, -925.1, 516.55),
      (34.6, -928.5, 516.66), (36.3, -929.6, 517.8), (38.3, -930.8, 519.15), (41.7, -932.7, 521.0), (44.7, -933.9, 522.4), (52.7, -936.3, 525.56),
      (58.2, -936.7, 525.66)]),
]
# Terrasse de la Cathédrale: OSM retaining wall 1493604424 (west and south edge), closed round the
# east side of the esplanade
TERRACES = [
    ('terrasse-cathedrale',
     [(54.0, -933.0), (46.0, -930.0), (46.0, -932.0), (43.0, -930.0), (40.0, -928.0), (39.0, -927.0),
      (39.0, -926.0), (43.9, -902.0), (44.45, -898.8), (45.15, -895.0), (46.0, -892.6), (47.5, -891.15),
      (49.5, -890.88), (51.9, -891.15), (57.5, -891.75), (60.2, -891.97), (62.0, -892.4)],   # w19: along the measured wall (walls/cathedrale.py)
     [(72.0, -893.0), (72.0, -935.0)]),
]
# deck ends pipeline/roads/build_roads.py pins to the real deck (DECK_ENDS: Pont Bessieres east / west, end
# nodes 35295146 / 35295147): the street there always meets the deck (the DTM dips 8 m at the west abutment)
PINNED_DECK_ENDS = {35295146, 35295147}
PIN_DECK_REACH = 14.0
NO_CARVE = {'46829069',    # decks resting on a bump of the DTM
            '1425301684'}  # (w16) comes out of the wall below the station terrace: the ground up there stays whole
ON_A_ROOF = {'363725083', '992455337'}  # (w19) paths on the paving of the Terrasse Jean-Monnet: drawn and ridden there (src/world/hero-flon/terrace.js); the ground under it came up to them
DECK_SIDE = 4.0      # m beside a surveyed deck in which a roof in the DTM must not stand over it
PIN_DECK_FLAT = 10.0   # street flush with the deck this far from a pinned end (the outline deck reaches 8 m past it)
MIX_TOL = 0.6       # overlapping ways: only targets within this of the dominant one are averaged
OVER_MOUTH = 3.0    # m: a way this much above the street at a tunnel's mouth runs over it
FREED = 1.5           # m a fix of the survey took off the ground (survey_fixes.py: the edge of a bridge, which the 2 m survey carries up to 8 m out in front of it)...
UP_THERE = 1.0        # ...a way whose target lies this much above what it left runs up there and writes nothing down here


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


class Fine(Grid):
    """A field on the 2 m grid, read from the half-metre survey (surface.py) wherever it still is what the survey says (`raw`).
    w15: a wall is half a metre wide there, the grid smears it over 2-3 m, into the street that runs along it."""

    def __init__(self, meta, H, raw):
        super().__init__(meta, H)
        same = np.abs(H - raw) < 0.02
        self.same = same[:-1, :-1] & same[:-1, 1:] & same[1:, :-1] & same[1:, 1:]

    def height(self, x, z, H=None):
        h = super().height(x, z, H)
        if H is not None:
            return h
        i = np.clip(np.floor((np.asarray(x, float) - self.x0) / self.res).astype(int), 0, self.cols - 2)
        j = np.clip(np.floor((np.asarray(z, float) - self.z0) / self.res).astype(int), 0, self.rows - 2)
        b = bare(x, z)
        return np.where(self.same[j, i] & np.isfinite(b), b, h)


def load_height():
    with open(os.path.join(OUT, 'meta.json')) as f:
        meta = json.load(f)
    os.makedirs(RAW, exist_ok=True)
    if not os.path.exists(ORIG):
        shutil.copyfile(os.path.join(OUT, 'height.bin'), ORIG)
        print('saved original bake ->', os.path.relpath(ORIG, ROOT))
    u = np.fromfile(ORIG, dtype='<u2').reshape(meta['rows'], meta['cols'])
    H = meta['offset'] + u.astype(np.float64) * meta['scale']
    return meta, survey_fixes.apply(H.copy(), meta), shafts.lay(laser25.lay(ground25.lay(H, meta), meta), meta)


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
    import tops
    return tops.open_ground(polys)      # (w19) the tops of garages and halls that are ground: the houses of the last build may still have them


# ----------------------------------------------------------------------------- 1-D profile helpers
def trail_grade(p):
    """The steepest a trail runs over TRAIL_WIN metres, as the survey has it (w19: footpaths down the slopes of the Vallee de la Jeunesse fall by
    30 to 45 %; held to 28 % they lay 1 m under the ground above, and the level path they meet below was lifted by 1.6 m). A step is no slope: the
    middle one of the slopes from sample to sample has to be as steep, less a fifth."""
    k = int(round(TRAIL_WIN / DS))
    if len(p) <= k:
        return 0.0
    each = np.abs(np.gradient(p, DS))
    middle = np.median(np.lib.stride_tricks.sliding_window_view(each, k + 1), axis=1)
    return float(np.minimum(np.abs(p[k:] - p[:-k]) / (k * DS), 1.25 * middle).max() * 1.05)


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


class Made:
    """Which vertices a stage set on purpose (a carved arch, a quay, the metro's bed ...): the last fit to the survey leaves them (w19)."""
    def __init__(self, H):
        self.was, self.mask = H.copy(), np.zeros(H.shape, bool)

    def stage(self, H, on_purpose=True):
        if on_purpose:
            self.mask |= np.abs(H - self.was) > 0.03
        self.was = H.copy()


def shifted(A, dj, di, fill):
    """The grid A moved so that each vertex holds the value of its neighbour (dj, di)."""
    out = np.full_like(A, fill)
    out[max(-dj, 0):A.shape[0] + min(-dj, 0), max(-di, 0):A.shape[1] + min(-di, 0)] = \
        A[max(dj, 0):A.shape[0] + min(dj, 0), max(di, 0):A.shape[1] + min(di, 0)]
    return out


def lipschitz2d(T, M, G, res, max_change, iters=40, brk=EDGE_BREAK, own=None, brk_other=None, walls=None, lead=None, pairs=None, bank=None):
    """(U + L) / 2 of the g-Lipschitz envelopes of T over the 8-connected vertex graph of mask M.
    Graph edges whose ends differ by more than brk (a real wall between two levels) are cut; where the ends belong to
    different ways (own: the way each vertex follows), the lower brk_other of the two vertices counts. walls: edges (j, i,
    dj, di) that cross a wall known from a map, always cut. lead: vertices on measured streets; they agree among themselves only (w18:
    every path up a terrace took the edge of the street along), and a path that runs onto one comes to its level, not half-way: along
    its own line (`pairs`, see ridden()), since a path beside a street, up or down a bank, has nothing to do with it. bank: the survey's height at vertices of trails, NaN elsewhere: between two of them
    the ground may fall as it does there (w19: the bends of a trail down a slope were pulled together, 1 m into the hill above and 1.6 m over the path below)."""
    sh = shifted
    Tm = np.where(M, T, np.nan)
    edges, follow = [], []
    for dj, di, f in ((-1, 0, 1), (1, 0, 1), (0, -1, 1), (0, 1, 1), (-1, -1, 2 ** .5), (-1, 1, 2 ** .5), (1, -1, 2 ** .5), (1, 1, 2 ** .5)):
        Gn = np.maximum(G, sh(G, dj, di, 0.0)) * res * f
        if bank is not None:
            Gn = np.fmax(Gn, np.abs(sh(bank, dj, di, np.nan) - bank))
        with np.errstate(invalid='ignore'):
            diff = np.abs(sh(Tm, dj, di, np.nan) - Tm)
            other = np.zeros(T.shape, bool) if own is None else sh(own, dj, di, -1) != own
            cut = ~(diff <= np.where(other, np.minimum(brk_other, sh(brk_other, dj, di, brk)), brk) * f) if own is not None else ~(diff <= brk * f)
        if walls is not None:
            q = walls[(walls[:, 2] == dj) & (walls[:, 3] == di)]
            cut[q[:, 0], q[:, 1]] = True
        Gn = np.where(cut, np.inf, Gn)
        edges.append((dj, di, Gn))
        if lead is not None:
            on = np.zeros(T.size, bool)
            on[np.concatenate([a[b - a == dj * T.shape[1] + di] for a, b in (pairs[:2], pairs[1::-1])])] = True
            follow.append((dj, di, np.where(~on.reshape(T.shape) | (other | (own < 0)) & (diff > WAY_BREAK * f), np.inf, Gn)))

    def spread(U, L, edges, free):
        """U and L carried over the edges, onto the vertices `free`, until nothing moves"""
        for _ in range(iters):
            U0, L0 = U.copy(), L.copy()
            for dj, di, Gn in edges:
                with np.errstate(invalid='ignore'):
                    U = np.where(free, np.fmin(U, sh(U, dj, di, np.inf) + Gn), U)
                    L = np.where(free, np.fmax(L, sh(L, dj, di, -np.inf) - Gn), L)
            if np.array_equal(U, U0) and np.array_equal(L, L0):
                break
        return U, L

    def limited(M, edges):
        U, L = spread(np.where(M, T, np.inf), np.where(M, T, -np.inf), edges, M)
        dl = np.where(M, np.clip(np.where(M, 0.5 * (U + L), 0) - np.where(M, T, 0), -max_change, max_change), 0.0)
        # full at the cells of a step, fading out over LIP_REACH cells of the corridor
        step = np.zeros(T.shape, bool)
        for dj, di, Gn in edges:
            with np.errstate(invalid='ignore'):
                step |= M & np.isfinite(Gn) & (np.abs(sh(Tm, dj, di, np.nan) - Tm) > Gn + 0.05)
        near = np.where(step, 1.0, 0.0)
        for _ in range(LIP_REACH):
            grow = near
            for dj, di, Gn in edges:
                grow = np.maximum(grow, np.where(np.isfinite(Gn), sh(near, dj, di, 0.0) - 1.0 / LIP_REACH, 0.0))
            near = np.where(M, grow, 0.0)
        return np.where(M, T + dl * near, T)

    out = limited(M, edges)
    if lead is not None:
        led = limited(M & lead, [(dj, di, np.where(sh(lead, dj, di, False) & lead, Gn, np.inf)) for dj, di, Gn in edges])
        out = np.where(M & lead, led, out)
        U, L = spread(np.where(M & lead, led, np.inf), np.where(M & lead, led, -np.inf), follow, M & ~lead)
        with np.errstate(invalid='ignore'):
            to = np.where(L > U, (L + U) / 2, np.clip(out, L, U))   # (between two streets on different levels: half-way)
        out = np.where(M & ~lead, np.clip(to, T - max_change * 2 ** .5, T + max_change * 2 ** .5), out)
    return out


def step_edges(grid, H):
    """[(vertex j, i, dj, di)]: the grid's edges (8 neighbours, both ways round) with a wall of the bare-earth survey between their ends: the
    ground rises STEP_WITHIN or more within a metre and STEP_ALL or more in all. What limits slopes or smooths may not work across them
    (w18: streets were drawn up towards walls beside them, and terraces beside streets came down as slopes, so no wall was found there)."""
    out = []
    for dj, di in ((0, 1), (1, 0), (1, 1), (1, -1)):
        a = H[:H.shape[0] - dj, max(0, -di):H.shape[1] - max(0, di)]
        b = H[dj:, max(0, di):H.shape[1] - max(0, -di)]
        j, i = np.nonzero(np.abs(a - b) > 0.5 * STEP_ALL)
        i = i + max(0, -di)
        L = grid.res * math.hypot(dj, di)
        t = np.arange(-1.0, L + 1.01, 0.25) / L
        g = bare(grid.x0 + grid.res * (i[:, None] + di * t), grid.z0 + grid.res * (j[:, None] + dj * t))
        rise = np.abs(g[:, 4:] - g[:, :-4])
        with np.errstate(invalid='ignore'):
            ok = (rise[:, 2:-2].max(1) >= STEP_WITHIN) & (np.ptp(g, axis=1) >= STEP_ALL)
        j, i = j[ok], i[ok]
        out += [np.column_stack([j, i, np.full(len(j), dj), np.full(len(j), di)]), np.column_stack([j + dj, i + di, np.full(len(j), -dj), np.full(len(j), -di)])]
    return np.concatenate(out)


def ridden(grid, ways, cols):
    """The pairs of neighbouring vertices a rider feels the difference of: corners of the cells that a way's centre line (and, on
    a street, its lanes) runs over. (flat index, flat index, difference the way's grade allows)."""
    out = {}
    for W in ways:
        ss, x, z, _ = densify(W['pts'], 0.5)
        tx, tz = np.gradient(x), np.gradient(z)
        tl = np.hypot(tx, tz) + 1e-9
        for o in ((-0.6, 0.0, 0.6) if W['kind'] in STREET_KINDS else (0.0,)):
            t = o * W['hw'] if W['band'] is None or not o else np.interp(ss, W['ss'], W['mid'] + o * W['half'])
            i = np.floor((x - tz / tl * t - grid.x0) / grid.res).astype(int)
            j = np.floor((z + tx / tl * t - grid.z0) / grid.res).astype(int)
            ok = (i >= 0) & (j >= 0) & (i < cols - 1) & (j < grid.rows - 1)
            k = np.unique(j[ok] * cols + i[ok])
            for a, b, f in ((0, 1, 1), (0, cols, 1), (1, cols + 1, 1), (cols, cols + 1, 1), (0, cols + 1, 2 ** .5), (1, cols, 2 ** .5)):
                for q in k:
                    e = (int(q + a), int(q + b))
                    out[e] = max(out.get(e, 0.0), W['g'] * grid.res * f)
    e = np.array(list(out), int).reshape(-1, 2)
    return e[:, 0], e[:, 1], np.array(list(out.values()))


def to_survey(T, M, H0, raisable, grid, pairs, inside, ring):
    """What the grade and step limits moved off the 2025 surface survey comes back to it (w15: a 0.5 m hump in Place de la
    Riponne along the terrace wall; 40 m of Rue Pierre-Viret 0.5 m too high, then 0.6 m too low). Only where the bare-earth
    survey H0 agrees with the surface (no tree, roof, wall or car there); the vertices between follow, fading out. Along a way
    (`pairs`) no step gets higher than it was, or than the way's grade allows. Corrections spread outwards only (w18): from the vertices
    `inside` the ways to the `ring` that carries a street's edge, and on to those behind it. What the survey knows there is a garden or a
    bank, and pulled up to that they had taken 1 km of kerbs along, past the survey's own level."""
    rank = np.where(inside, 0, np.where(ring, 1, 2))
    X, Z = np.meshgrid(grid.x0 + grid.res * np.arange(T.shape[1]), grid.z0 + grid.res * np.arange(T.shape[0]))
    lo, hi = around(X, Z)
    with np.errstate(invalid='ignore'):
        sure_lo, sure_hi = M & (rank != 1) & (H0 > lo - SURVEY_KNOWN), M & (rank != 1) & (H0 < hi + SURVEY_KNOWN)
    sure = sure_lo | sure_hi   # (these go towards H0, never past it)
    lo, hi = np.where(sure_lo, lo - SURVEY_TOL, -np.inf), np.where(sure_hi, hi + SURVEY_TOL, np.inf)
    a, b, grade = pairs
    out = T.copy()
    for sign in (-1, 1):
        need = np.maximum(out - hi, 0) if sign < 0 else np.where(raisable, np.maximum(lo - out, 0), 0)
        need[need > SURVEY_MOST] = 0
        room = np.where(sure, np.maximum(sign * (H0 - out), need), np.inf)
        d = need
        for _ in range(12):
            g = d
            for dj, di, f in ((-1, 0, 1), (1, 0, 1), (0, -1, 1), (0, 1, 1), (-1, -1, 2 ** .5), (-1, 1, 2 ** .5), (1, -1, 2 ** .5), (1, 1, 2 ** .5)):
                near = (np.abs(np.roll(out, (dj, di), (0, 1)) - out) <= SURVEY_SAME * f) & (np.roll(rank, (dj, di), (0, 1)) <= rank)
                g = np.maximum(g, np.where(near, np.roll(d, (dj, di), (0, 1)) - SURVEY_EASE * grid.res * f, 0))
            g = np.where(M, np.minimum(g, room), 0)
            if np.array_equal(g, d):
                break
            d = g
        # the largest correction within `d` that leaves every pair at most as steep as before, or as the grade allows
        d, t = d.ravel().copy(), sign * out.ravel()
        most = np.maximum(np.abs(t[a] - t[b]), grade)
        for _ in range(400):
            d0 = d.copy()
            np.minimum.at(d, a, d0[b] + most - (t[a] - t[b]))
            np.minimum.at(d, b, d0[a] + most - (t[b] - t[a]))
            if np.abs(d - d0).max() < 1e-4:
                break
        out += sign * np.maximum(d, 0).reshape(T.shape)
    return out


SIDE_KINDS = {'footway', 'path', 'cycleway', 'pedestrian'}
STREET_KINDS = {'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'service', 'primary_link',
                'secondary_link', 'tertiary_link', 'busway'}


class Streets:
    """Centre lines of the ground streets, for sidewalks drawn on the edge of a retaining wall (w14)."""

    def __init__(self, ways):
        self.w = [w for w in ways if w['kind'] in STREET_KINDS and not (w.get('bridge') or w.get('tunnel') or w.get('indoor')
                                                                          or w.get('area') or w.get('ys')) and len(w['pts']) >= 4]
        self.lines = [LineString(np.asarray(w['pts'], float).reshape(-1, 2)) for w in self.w]
        self.hw = [float(w.get('width') or 6.0) / 2 for w in self.w]
        self.tree = shapely.STRtree(self.lines)
        self.n = 0

    def side_level(self, gb, x, z, nx, nz, d, D, moved, cliff=1.2, edge=4.5, tol=0.6):
        """Where the ground left and right of a sidewalk's centre line differs by more than `cliff`, the line lies on a
        wall: its median reads the wall's face, 1-2 m under the street it belongs to (Rue du Grand-Pont: the 2-D pass
        then drew the whole street down). There d and D take the ground on the side of the nearest street (kerb within
        `edge`) that lies at that street's level; `moved` marks the samples."""
        u = np.array([0.8, 1.2, 1.6, 2.0, 2.4])
        r = np.median(gb.height(x[:, None] + u * nx[:, None], z[:, None] + u * nz[:, None]), axis=1)
        l = np.median(gb.height(x[:, None] - u * nx[:, None], z[:, None] - u * nz[:, None]), axis=1)
        for i in np.nonzero((np.abs(r - l) > cliff) & ~moved)[0]:   # (moved: a known wall has settled it)
            q = Point(x[i], z[i]); best = None
            for k in self.tree.query(q.buffer(edge + 8.0)):
                gap = self.lines[k].distance(q) - self.hw[k]
                if gap > edge or (best is not None and gap >= best[0]):
                    continue
                c = self.lines[k].interpolate(self.lines[k].project(q))
                s = (c.x - x[i]) * nx[i] + (c.y - z[i]) * nz[i]
                lv = r[i] if s > 0 else l[i]
                if abs(s) >= 1.0 and abs(lv - float(gb.height(np.array([c.x]), np.array([c.y]))[0])) <= tol:
                    best = (gap, lv)
            if best is not None:
                self.n += abs(best[1] - d[i]) > 0.15
                d[i] = best[1]; D[i, :] = best[1]; moved[i] = True


def wall_side(gb, x, z, nx, nz, d, D, moved, cliff=1.5, run=3, gap=3, fit=0.5):
    """A path mapped right on the face of a wall (w15): the survey reads the middle of the face there, the path ran half
    way up it, and the 2-D pass joined the two levels over it into one 10 m slope. Runs of such samples take the level of
    the side the path lies on: the one the surface survey shows on its line, or else the one its ends come from.
    Returns how many samples were set."""
    out = np.array([2.5, 3.0, 3.5, 4.0])
    at = lambda o: gb.height(x + nx * o, z + nz * o)
    a = np.median(gb.height(x[:, None] - out * nx[:, None], z[:, None] - out * nz[:, None]), axis=1)
    b = np.median(gb.height(x[:, None] + out * nx[:, None], z[:, None] + out * nz[:, None]), axis=1)
    on = (np.abs(a - b) > cliff) & (np.abs(at(-1.3) - at(1.3)) > 0.7 * np.abs(at(-2.6) - at(2.6))) & ~moved
    if on.sum() < run:
        return 0
    n, k = 0, 0
    top = surface(x[:, None] + np.array([-0.5, 0.0, 0.5]) * nx[:, None], z[:, None] + np.array([-0.5, 0.0, 0.5]) * nz[:, None])
    while k < len(x):
        if not on[k]:
            k += 1
            continue
        e = k                                       # the run k..e, over gaps of up to `gap` samples
        for j in range(k + 1, len(x)):
            if on[j] and np.sign(a[j] - b[j]) == np.sign(a[k] - b[k]):
                e = j
            elif j - e > gap:
                break
        r = np.arange(k, e + 1)
        if on[r].sum() >= run:
            va, vb = (np.abs(top[r] - a[r, None]) < fit).sum(), (np.abs(top[r] - b[r, None]) < fit).sum()
            side = None
            if va + vb >= 1.2 * len(r) and max(va, vb) >= 0.65 * (va + vb):
                side = a if va > vb else b
            else:                                   # roofs or trees over it
                ends = [(d[q], i) for q, i in ((k - 3, k), (e + 3, e)) if 0 <= q < len(x)]
                ca, cb = (sum(abs(v - s_[i]) for v, i in ends) for s_ in (a, b))
                if ends and abs(ca - cb) > 1.0:
                    side = a if ca < cb else b
            if side is not None:
                v = ndimage.median_filter(side[r], size=5, mode='nearest')
                d[r] = v; D[r] = v[:, None]; moved[r] = True
                n += len(r)
        k = e + 1
    return n


def dense_deck(a, step=1.0):
    """Deck points at most `step` m apart. (w14: build_roads.py adds points to a deck only where it touches the ground,
    so the lowest height per segment, and with it the ground under two steep decks, flipped with every bake.)"""
    out = [a[0]]
    for p, q in zip(a[:-1], a[1:]):
        n = max(1, int(np.ceil(np.hypot(*(q - p)[:2]) / step - 1e-6)))
        out += [p + (q - p) * k / n for k in range(1, n + 1)]
    return np.array(out)


def local_corrections(cs, cv, g):
    """Corrections cv at arc lengths cs, fading to none at half the way's grade g between anchors far apart (w14: they
    ran linearly to the next anchor, so 1.7 m at the south end of the Grand-Pont humped 60 m of street)."""
    r = 4.0 + np.abs(cv) / (0.5 * g)
    s_, v_ = [cs[0] - r[0]], [0.0]
    for k in range(len(cs)):
        s_.append(cs[k]); v_.append(cv[k])
        if k + 1 < len(cs) and cs[k + 1] - cs[k] > r[k] + r[k + 1]:
            s_ += [cs[k] + r[k], cs[k + 1] - r[k + 1]]; v_ += [0.0, 0.0]
    return np.array(s_ + [cs[-1] + r[-1]]), np.array(v_ + [0.0])


FOLLOW, FOLLOW_MOST = 0.4, 2.0   # m: how far beside a measured street a path still lies on it, and the most its level is off there


def follow_streets(ways):
    """A sidewalk or a crossing whose line lies on a measured street (up to the back of its pavement) has that street's level there,
    whatever its own cross-section read (w18: mapped on the foot of a wall it read half the wall's height, and the pavement of Rue
    Pré-du-Marché rose 1.4 m towards it). The rest of its line fades back to its own profile."""
    S = [W for W in ways if W['band'] is not None]
    tree = shapely.STRtree([LineString(W['pts']) for W in S])
    n = 0
    for W in ways:
        if W['kind'] not in SIDE_KINDS or W['steps']:
            continue
        best, y, c = np.full(len(W['x']), FOLLOW), np.full(len(W['x']), np.nan), W['c'].copy()
        for k, i in zip(*tree.query(shapely.points(W['x'], W['z']), predicate='dwithin', distance=20.0)):
            V = S[i]
            s, t = V['sec'].locate(W['x'][k], W['z'][k])
            at = lambda q: float(np.interp(s, V['ss'], q))
            out = max(at(V['band'][0]) - t, t - at(V['band'][1]))
            if out >= best[k] or not 0 < s < V['sec'].L:
                continue
            v = at(V['p']) + at(V['c']) * t
            if abs(v - W['p'][k]) > (FOLLOW_MOST if out > -0.5 and not W['side'] else JUNC_TOL):
                continue                                                    # over or under it, or on top of the wall behind it
            best[k], y[k] = out, v
            j = min(int(s / DS), len(V['nx']) - 1)
            slope = float(np.interp(s, V['ss'], np.gradient(V['p'], V['ss']))) if len(V['p']) > 1 else 0.0
            # its cross-fall is the street's slope in that direction: partly across the street, partly along it
            c[k] = at(V['c']) * (W['nx'][k] * V['nx'][j] + W['nz'][k] * V['nz'][j]) + slope * (W['nx'][k] * V['nz'][j] - W['nz'][k] * V['nx'][j])
        hit = W['on'] = np.isfinite(y)
        if not hit.any():
            continue
        q = np.interp(W['ss'], *local_corrections(W['ss'][hit], (y - W['p'])[hit], W['g']))
        W['p'], W['dref'] = W['p'] + q, np.where(hit, y, W['dref'] + q)
        W['need'] = np.where(hit, -np.inf, W['need'])
        W['c'] = np.clip(c, -CROSS_MAX, CROSS_MAX)
        n += int(hit.sum())
    return n


def end_cliff(ss, sn, d, D, y, moved, reach=PIN_DECK_REACH, tol=0.35, back=1.0):
    """Profile d and cross-sections D of a street at a deck end (arc length sn, deck height y): on each side of the end,
    samples more than tol off the deck, up to the first one within `back` of it (at most `reach` away), are replaced
    by the line from the deck to that sample."""
    for side in (1, -1):
        k = np.nonzero((side * (ss - sn) >= -1e-6) & (side * (ss - sn) <= reach))[0]
        if side < 0:
            k = k[::-1]
        if len(k) < 2 or abs(d[k[0]] - y) <= tol:
            continue
        ok = np.nonzero(np.abs(d[k] - y) <= back)[0]
        if not len(ok):
            continue
        e = min(ok[0] + 1, len(k) - 1)   # one sample past the lip
        f = np.abs(ss[k[:e]] - sn) / max(abs(ss[k[e]] - sn), 1e-6)
        v = y + (d[k[e]] - y) * f
        d[k[:e]] = v; D[k[:e]] = v[:, None]; moved[k[:e]] = True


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


def band_corners(grid, W, cols):
    """...of all cells under a surveyed street from the back of one pavement to the back of the other."""
    ss, x, z, _ = densify(W['pts'], 0.5)
    tx, tz = np.gradient(x), np.gradient(z)
    tl = np.hypot(tx, tz) + 1e-9
    lo, hi = (np.interp(ss, W['ss'], v)[:, None] for v in W['band'])
    t = lo + (hi - lo) * np.linspace(0, 1, int(np.ceil((hi - lo).max() / 0.5)) + 1)
    i = np.clip(np.floor((x[:, None] - tz[:, None] / tl[:, None] * t - grid.x0) / grid.res).astype(int), 0, grid.cols - 2)
    j = np.clip(np.floor((z[:, None] + tx[:, None] / tl[:, None] * t - grid.z0) / grid.res).astype(int), 0, grid.rows - 2)
    k = np.unique(j * cols + i)
    return np.unique(np.concatenate([k, k + 1, k + cols, k + cols + 1]))


def line_corners(grid, W, cols):
    """Flat indices of the corners of the triangles the way's centre line runs over."""
    ss, x, z, _ = densify(W['pts'], 0.25)
    fx, fz = (x - grid.x0) / grid.res, (z - grid.z0) / grid.res
    i = np.clip(np.floor(fx).astype(int), 0, grid.cols - 2); j = np.clip(np.floor(fz).astype(int), 0, grid.rows - 2)
    k = j * cols + i
    return np.unique(np.concatenate([k + 1, k + cols, np.where(fx - i + fz - j <= 1, k, k + cols + 1)]))


def repair(grid, Hn, base, ways, fixable, low_ok, passes=2, lim=0.3, reach=2.5, known=None, own=None):
    cols = grid.cols
    Hf, B, F, LO = Hn.ravel(), base.ravel(), fixable.ravel(), low_ok.ravel()
    n = 0
    order = sorted(ways, key=lambda W: W['wk'])
    num = {id(W): k for k, W in enumerate(ways)}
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
            if known is not None:
                seg = (grid.x0 + (ks % cols) * grid.res, grid.z0 + (ks // cols) * grid.res, np.interp(Ss, ss, x), np.interp(Ss, ss, z))
                ok &= ~known.across(*seg) & ~(known.across(*seg, mouths=True) & (own[ks] != num[id(W)]) & (own[ks] >= 0))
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


ROOF_PARKS = ['1012']
ROOF_PARKS_F = os.path.join(ROOT, 'reports', 'fix-w11', 'buildings', 'roof-parks.json')
# (w13) CC_RP_BAND=1: also lift the roof ways' riding band (and feed the roof into the source ground). It makes
# footway 360123305 flat at the roof level, but the 2 m grid then crosses the rendered car-park facade with 4-6 m
# pyramids (reports/fix-w13/ground/compare/monrepos-wide-cam.jpg): off; the footway needs a roofway deck
RP_BAND = bool(os.environ.get('CC_RP_BAND'))


# (w15) The lawn's edge on the street sides of a roof park. The lifted ground must stop a cell short of the
# facade, so its edge ran in and out of the flat roof as a row of teeth. Now the lawn is a plane that dips
# under the roof along a straight line `path` metres behind the facade; in front of it the roof itself shows,
# as the asphalt path that lies there. The plane must reach one grid diagonal to both sides of that line, so
# `path` cannot be less than about 5.5 m where the diagonal points at the facade (2.8 + 2.8 m), 3.5 m elsewhere.
ROOF_PARK_EDGES = {
    '1012': dict(roof=511.6, slope=0.085, top=0.24,
                 lines=[((428.82, -605.25), (517.97, -550.48), 5.6), ((517.97, -550.48), (531.32, -572.20), 3.6)]),
}


def roof_park_lawn(edge, x, z, ry):
    """Heights of the lifted vertices (x, z) of a roof park: see ROOF_PARK_EDGES. Roof parts at another level
    (pool hall, boxes) keep their own height ry."""
    lawn = np.abs(ry - edge['roof']) < 0.6
    if not lawn.any():
        return ry
    d = np.full(len(x), np.inf)
    cx, cz = float(x[lawn].mean()), float(z[lawn].mean())
    for (ax, az), (bx, bz), path in edge['lines']:
        L = np.hypot(bx - ax, bz - az)
        nx, nz = -(bz - az) / L, (bx - ax) / L
        if (cx - ax) * nx + (cz - az) * nz < 0:
            nx, nz = -nx, -nz
        d = np.minimum(d, (x - ax) * nx + (z - az) * nz - path)
    return np.where(lawn, edge['roof'] + np.minimum(d * edge['slope'], edge['top']), ry)


def roof_park_lifts(grid, roads):
    """Roof parks (Wave 11, stfrancois-w11-01): parks laid on a car-park roof (Mon-Repos) that the DTM
    removed with the structure. pipeline/buildings writes the roof level on a 2 m grid inside such a
    footprint (ROOF_PARKS_F, ROOF_PARKS keys). Returns [(j, i, y)]: the roof vertices whose 8 neighbours
    are all on the roof (w12, stfrancois-w12-01: an edge vertex lifted alone stood as an 8 m pyramid
    against the facade) plus (w13) the riding band of the ways on the roof (OSM layer >= 1, mostly over
    the roof grid: footways 360123305 / 304691295) and its 8-neighbours on the roof. Footway 360123305
    hugs the park edge 3 m inside the outline: with only the inner vertices lifted its riding cells
    alternated 502 / 511.6 m (8 robot ledges); its ends meet the ground at 511.2-511.4 m, the roof level."""
    if not os.path.exists(ROOF_PARKS_F):
        return []
    with open(ROOF_PARKS_F) as f:
        rp = json.load(f)
    rows, cols = grid.rows, grid.cols
    out = []
    for key in ROOF_PARKS:
        if key not in rp:
            continue
        g_ = np.asarray(rp[key]['roof_grid_2m'], float)
        pj, pi = grid.nearest(g_[:, 0], g_[:, 1])
        ry = g_[:, 3].copy()
        # a roof piece standing proud of the park (pool-hall roof, rooftop boxes) is not the park:
        # outliers above the median roof + 2 m take the median (their spikes stood along the back edge)
        med = float(np.nanmedian(ry))
        ry = np.where(ry > med + 2.0, med, ry)
        ok = np.isfinite(ry)
        pj, pi, ry = pj[ok], pi[ok], ry[ok]
        on_roof = np.zeros((rows, cols), bool); on_roof[pj, pi] = True
        sel = ndimage.binary_erosion(on_roof, structure=np.ones((3, 3), bool))
        if key in ROOF_PARK_EDGES:
            ry = roof_park_lawn(ROOF_PARK_EDGES[key], grid.x0 + grid.res * pi, grid.z0 + grid.res * pj, ry)
        if not RP_BAND:
            out.append((key, pj[sel[pj, pi]], pi[sel[pj, pi]], ry[sel[pj, pi]], []))
            continue
        band = np.zeros(rows * cols, bool)
        names = []
        for w in roads['ways']:
            if w.get('layer', 0) < 1 or w.get('bridge') or w.get('tunnel') or w.get('area') or w['kind'] in SKIP_KINDS:
                continue
            P = np.asarray(w['pts'], float).reshape(-1, 2)
            if len(P) < 2:
                continue
            _, x, z, _ = densify(P, 1.0)
            jj, ii = grid.nearest(x, z)
            if on_roof[jj, ii].mean() < 0.6:
                continue
            band[cell_corners(grid, dict(pts=P, hw=max(0.75, float(w.get('width') or 2.0) / 2)), cols)] = True
            names.append(w['id'])
        ride = band.reshape(rows, cols)
        band = ndimage.binary_dilation(ride, structure=np.ones((3, 3), bool))
        sel |= band & on_roof
        k = sel[pj, pi]
        pj, pi, ry = pj[k], pi[k], ry[k]
        # the roof way's own riding corners just past the roof grid (it hugs the edge) take the nearest
        # roof level too. Nothing within RP_EDGE of the outline (or outside it) is lifted: service road
        # 360123308 runs 2 m outside the outline, 10 m below and 5.5 m from the footway, so the edge
        # slope must stand on the outline itself, between the two riding bands (the car-park wall's line)
        RP_EDGE = 0.25
        ymap = np.full((rows, cols), np.nan); ymap[pj, pi] = ry
        _, (nj, ni) = ndimage.distance_transform_edt(~on_roof, return_indices=True)
        ext = ride & ~on_roof
        if ext.any():
            ej, ei = np.nonzero(ext)
            ey = ymap[nj[ej, ei], ni[ej, ei]]
            ok = np.isfinite(ey)
            pj, pi, ry = np.r_[pj, ej[ok]], np.r_[pi, ei[ok]], np.r_[ry, ey[ok]]
        rings = [Polygon(r_) for r_ in rp[key].get('outline', []) if len(r_) >= 3]
        rings = [r_ if r_.is_valid else r_.buffer(0) for r_ in rings]
        if rings:
            # ...and every 8-neighbour of a lifted vertex is inside the outline too: a triangle from a lifted
            # vertex to the street outside crossed the facade plane as a 4-6 m pyramid in front of it; this
            # way the one-cell slope stands behind the facade (the outer ring stays at the street)
            out_pg = shapely.union_all(rings).buffer(-RP_EDGE)
            j0_, j1_, i0_, i1_ = pj.min() - 2, pj.max() + 2, pi.min() - 2, pi.max() + 2
            JJ, II = np.mgrid[j0_:j1_ + 1, i0_:i1_ + 1]
            ins = shapely.contains_xy(out_pg, grid.x0 + grid.res * II, grid.z0 + grid.res * JJ)
            ins = ndimage.binary_erosion(ins, structure=np.ones((3, 3), bool))
            k = ins[pj - j0_, pi - i0_]
            pj, pi, ry = pj[k], pi[k], ry[k]
        out.append((key, pj, pi, ry, names))
    return out


SNAP_DIR = os.environ.get('CC_SNAP')   # diagnostics: save the field after each stage (.npy, float32)
DRY = bool(os.environ.get('CC_DRY'))   # diagnostics: write nothing (height.bin, pre-walls, report)


def snap(name, H):
    if SNAP_DIR:
        os.makedirs(SNAP_DIR, exist_ok=True)
        np.save(os.path.join(SNAP_DIR, name + '.npy'), H.astype(np.float32))


def level_steps():
    """(w19, find 34) Steps under which the survey of the stairs (pipeline/stairs/survey.json) has level ground from end to end: they are mapped a metre beside
    their place, at the foot of the wall they climb. Laid as a way they lifted the yard before it by 2 m."""
    with open(os.path.join(ROOT, 'pipeline', 'stairs', 'survey.json')) as f:
        S = json.load(f)
    return {int(k) for k, v in S.items() if k.isdigit() and v and v.get('seen', 0) > 0.8 and v.get('L', 0) > 2 and v.get('y')
            and max(q[1] for q in v['y']) - min(q[1] for q in v['y']) < 0.15}


# ----------------------------------------------------------------------------- main
def main():
    t0 = time.time()
    meta, H0, raw = load_height()
    grid = Grid(meta, H0)
    lake = meta['lakeLevel']
    rows, cols = H0.shape
    with open(os.path.join(ROOT, 'public', 'data', 'roads', 'roads.json')) as f:
        roads = json.load(f)
    with open(os.path.join(ROOT, 'public', 'data', 'roads', 'bridges.json')) as f:
        bridges = json.load(f)
    # The approach ramps build_roads.py derives from this heightfield are never ground to keep: the street rises to the
    # deck here and --bridges-only shrinks them afterwards. (w14: frozen as decks they moved with every bake, and the
    # bake flipped between two states, up to 8 m apart at the Grand-Pont and Bessieres ends.)
    bridges['decks'] = [d for d in bridges['decks'] if not d.get('approach')]

    # (w13) roof parks enter the source ground: way profiles, junctions and the frozen interiors then
    # follow the roof (the footway on it was profiled through the 9 m DTM hole under it); stage 16 below
    # re-imposes the same vertices at the end
    rp_lifts = roof_park_lifts(grid, roads)
    for key, pj, pi, ry, names in (rp_lifts if RP_BAND else []):
        H0[pj, pi] = np.maximum(H0[pj, pi], ry)
        print(f'roof park {key}: source ground lifted at {len(pj)} vertices (roof ways {names})')
    # --- frozen masks
    lake_m = H0 <= lake + LAKE_PAD
    # bridge decks: footprint (+0.25 m) and the lowest deck height over each vertex
    deck_m = np.zeros((rows, cols), bool)
    deck_y = np.full((rows, cols), np.inf)
    # (w14) short steep decks (steps, a lift) at their own end heights: build_roads.py lifts them onto this ground
    short = {}
    for w in roads['ways']:
        if w.get('bridge') and w.get('ys') and len(w['ys']) == len(w['pts']) // 2:
            q = np.c_[np.asarray(w['pts'], float).reshape(-1, 2), np.asarray(w['ys'], float)]
            if np.hypot(*np.diff(q[:, :2], axis=0).T).sum() < 6.0:
                short[f"way/{w['id']}"] = q
    for d in bridges['decks']:
        a = np.asarray(d['pts'], float)
        if len(a) < 2:
            continue
        a = dense_deck(short.get(str(d['id']), a))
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
    # each area: robust plane (quadratic if the plane leaves > 0.5 m RMS) + a smooth residual bounded
    # to +-AREA_RES; cells more than AREA_DEV off the fit (another level inside the polygon) keep the DTM
    A_T, A_M, a_stats = polish.fit_areas(grid, H0, area_geoms, frozen, res_max=AREA_RES, dev_max=AREA_DEV)
    dist_out, (nj, ni) = ndimage.distance_transform_edt(~A_M, return_indices=True)
    dist_out = dist_out * grid.res
    A_ext = A_T[nj, ni]                    # fitted surface carried outwards for the blend
    A_ext = np.clip(A_ext, H0 - AREA_DEV, H0 + AREA_DEV)
    wa = np.clip(1 - dist_out / BLEND, 0, 1)
    wa = wa * wa * (3 - 2 * wa)
    wa[frozen] = 0
    base = H0 + wa * (A_ext - H0)
    area_m = A_M
    print(f'areas: {len(area_geoms)} polygons, {A_M.sum()} cells fitted, '
          f'{sum(1 for a in a_stats if a[2] == 2)} quadratic, '
          f'{sum(a[4] for a in a_stats)} off-level cells ({time.time() - t0:.1f}s)')
    # (w15) the survey climbs the headwall in the last metres before a tunnel mouth: the streets read the line in
    # front of it there instead (mouths.py), or they come up to the mouth in a hump
    street_src = base.copy()
    mouths_ = tunnel_mouths()
    for mx, mz, ux_, uz_, half_, y0_, k_ in mouths_:
        j0, j1, i0, i1 = grid.window(mx - half_ - 5, mz - half_ - 5, mx + half_ + 5, mz + half_ + 5)
        jj, ii = np.mgrid[j0:j1 + 1, i0:i1 + 1]
        cx, cz = grid.x0 + ii * grid.res - mx, grid.z0 + jj * grid.res - mz
        out_, lat_ = cx * ux_ + cz * uz_, np.abs(cx * uz_ - cz * ux_)
        near_ = (out_ > -3.0) & (out_ < CLIMB) & (lat_ <= half_ + 1.5)
        sl = (slice(j0, j1 + 1), slice(i0, i1 + 1))
        street_src[sl] = np.where(near_, np.minimum(street_src[sl], y0_ + k_ * out_), street_src[sl])
    print(f'tunnel mouths: {len(mouths_)}, {int((street_src < base - 0.05).sum())} cells of the headwalls not read by the streets')
    gb_street, gb_over = Fine(meta, street_src, raw), Fine(meta, base, raw)

    # --- 2. per-way profiles
    bridge_node_y = {}
    for w in roads['ways']:
        if w.get('ys'):
            for nid, y in zip(w['nodes'], w['ys']):
                bridge_node_y[nid] = y
    ways = []
    skipped = {}
    flat = level_steps()
    streets = Streets(roads['ways'])
    known = FixedWalls()
    on_wall = 0
    for w in roads['ways']:
        why = None
        if w.get('bridge'): why = 'bridge'
        elif w.get('tunnel'): why = 'tunnel'
        elif w.get('indoor'): why = 'indoor'
        elif w.get('ys') or str(w['id']) in ON_A_ROOF: why = 'deck'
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
        # a path over a mouth (it crosses the ground behind the headwall) reads that ground
        gb = gb_street
        for mx, mz, ux_, uz_, half_, _, _ in mouths_:
            out_, lat_ = (x - mx) * ux_ + (z - mz) * uz_, np.abs((x - mx) * uz_ - (z - mz) * ux_)
            if ((out_ < -0.8) & (out_ > -12.0) & (lat_ <= half_ + 1.5)).any():
                gb = gb_over
        jj, ii = grid.nearest(x, z)
        on_deck = (deck_m & (H0 >= deck_y - UNDER_DECK))[jj, ii]
        if w.get('layer', 0) > 0 and on_deck.mean() > 0.3:
            skipped['deck'] = skipped.get('deck', 0) + 1
            continue
        steps = w['kind'] == 'steps' or bool(w.get('steps'))
        if steps and w['id'] in flat:
            skipped['level steps'] = skipped.get('level steps', 0) + 1
            continue
        hw = max(0.75, float(w.get('width') or 2.0) / 2)
        # tangents / normals
        tx = np.gradient(x); tz = np.gradient(z)
        tl = np.hypot(tx, tz) + 1e-9
        tx /= tl; tz /= tl
        nx, nz = -tz, tx
        nu = max(3, int(np.ceil(2 * hw / 1.0)) + 1)
        # w18: a surveyed street from kerb to kerb (its line is the painted one, often metres off the middle), and `band`
        # from the back of one pavement to the back of the other
        sec, band, mid, half = None, None, np.zeros(len(x)), np.full(len(x), hw)
        if w.get('e') and w['kind'] in STREET_KINDS:
            sec = sections.of(w)
            left, right = sec.kerb(ss, -1), sec.kerb(ss, 1)
            mid, half = (right - left) / 2, np.maximum((left + right) / 2, 0.75)
            band = (-left - sec.pavement(ss, -1), right + sec.pavement(ss, 1))
        u = mid[:, None] + half[:, None] * np.linspace(-1, 1, nu)
        X = x[:, None] + u * nx[:, None]
        Z = z[:, None] + u * nz[:, None]
        Xr, Zr, beside = known.own_side(pts, x, z, X, Z)   # beside a known wall: that side's level
        D = gb.height(Xr, Zr)
        jx, ix = grid.nearest(Xr, Zr)
        # lake / harbour cells beside a quay are not part of the walking surface
        Dm = np.where(lake_m[jx, ix], np.nan, D)
        allw = np.all(np.isnan(Dm), axis=1)
        Dm[allw] = D[allw]
        d = np.nanmedian(Dm, axis=1)
        D = np.where(np.isnan(Dm), d[:, None], Dm)
        if beside.any():   # a strip narrower than CLEAR read the next terrace: the ground is never above the surface survey
            top = ndimage.median_filter(surface(x, z), size=7, mode='nearest')   # (single samples: half of the face)
            low = beside & (top < d - 0.1) & (top > d - 1.6)
            D[low] += (top - d)[low, None]; d[low] = top[low]
        moved = beside.copy()   # samples not read from the ground on the centre line
        if w['kind'] in SIDE_KINDS and not w.get('steps'):
            streets.side_level(gb, x, z, nx, nz, d, D, moved)
        if hw <= 2.0 and not steps:
            on_wall += wall_side(gb, x, z, nx, nz, d, D, moved)
        # (w13) at a pinned deck end the abutment's DTM cliff is not the street: its last PIN_DECK_REACH m
        # read the deck height (else the grade envelope drags the street 1.5-2 m down 30 m back)
        for nid, sn in zip(nodes, snode):
            if nid in PINNED_DECK_ENDS and nid in bridge_node_y:
                near = np.abs(ss - sn) <= PIN_DECK_REACH
                d[near] = bridge_node_y[nid]; D[near] = bridge_node_y[nid]
            elif nid in bridge_node_y:
                # (w14) any other deck end: the DTM's cliff between the end node and the street behind it is bridged
                # by a straight line, where the street comes back to deck level within PIN_DECK_REACH (Grand-Pont
                # south: 4.5 m deep, 3 m wide; its correction humped 60 m of street by up to 1.8 m)
                end_cliff(ss, sn, d, D, bridge_node_y[nid], moved)
        # cross-fall: least-squares slope across the corridor, clamped
        uc = u - mid[:, None]
        c = ((D - D.mean(axis=1, keepdims=True)) * uc).sum(axis=1) / np.maximum((uc * uc).sum(axis=1), 1e-9)
        c = np.clip(ndimage.gaussian_filter1d(c, 3, mode='nearest'), -CROSS_MAX, CROSS_MAX)
        d = d - c * mid   # (the median is the level in the middle of the carriageway)
        trail = w['kind'] in TRAILS and w.get('footway') not in ('sidewalk', 'crossing') and not steps and len(d) > TRAIL_WIN / DS
        # (w19) past its ends a trail goes on as steep as it came: smoothed against a level end, one that falls by 34 % met the path below 0.5 m too high
        ext = int(TRAIL_WIN / DS) if trail else 0
        d_ = np.pad(d, ext, mode='reflect', reflect_type='odd') if trail else d
        if len(d) >= 5:
            p = ndimage.median_filter(d_, size=5, mode='nearest')
        else:
            p = d_.copy()
        p = ndimage.gaussian_filter1d(p, 2.0 / DS, mode='nearest')[ext:ext + len(d)]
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
            g = STEEP.get(w['id'], float(np.clip(sustained * 1.05, G_WAY, G_WAY_MAX)))
            if trail and w['id'] not in STEEP:
                g = max(g, min(trail_grade(p), G_TRAIL))
        p = lipschitz_mid(p, g, DS)
        # next to building walls: never lower the street > WALL_LOWER -> raise the profile
        nw = outside_wall[jx, ix]
        need = np.where(nw, low_ok[jx, ix] - c[:, None] * u, -np.inf).max(axis=1)
        need = np.where(need > dref + NEED_MAX, -np.inf, need)   # a wall top, not a street level
        if np.any(need > p):
            p = lipschitz_raise(np.maximum(p, need), g, DS)
        p = np.clip(p, dref - MAX_DEV, dref + MAX_DEV)
        # anchors: frozen centreline cells keep the original DTM
        resting = deck_m & (H0 >= deck_y - UNDER_DECK)
        fr = (resting | (bld_m & ~bld_edge))[jj, ii]
        ways.append(dict(id=w['id'], kind=w['kind'], steps=steps, hw=hw, pts=pts, nodes=nodes, snode=snode,
                         ss=ss, x=x, z=z, p=p, c=c, g=g, frozen=fr, d0=np.where(moved, d, grid.height(x, z)),
                         wk=1.0 + float(w.get('width') or 2.0), need=need, dref=dref, band=band, mid=mid, half=half, sec=sec, nx=nx, nz=nz,
                         side=w.get('footway') in ('sidewalk', 'crossing'), on=np.full(len(x), band is not None)))
    print(f'profiles: {len(ways)} ways, skipped {skipped}, {streets.n * DS:.0f} m of sidewalks on wall edges set to their street\'s level, {on_wall * DS:.0f} m on a wall\'s face to the side they lie on ({time.time() - t0:.1f}s)')

    print(f'on a street: {follow_streets(ways) * DS:.0f} m of sidewalks and crossings take its level')

    # --- 3. junction consistency + anchors
    for W in ways:
        W['lo_b'] = W['dref'] - MAX_DEV; W['hi_b'] = W['dref'] + MAX_DEV
    for it in range(3):
        node_acc = {}
        for wi, W in enumerate(ways):
            for nid, sn in zip(W['nodes'], W['snode']):
                v = float(np.interp(sn, W['ss'], W['p']))
                a = node_acc.setdefault(nid, [0.0, 0.0, 0, 0.0, 0.0])
                a[0] += W['wk'] * v; a[1] += W['wk']; a[2] += 1
                if W['on'][int(np.argmin(np.abs(W['ss'] - sn)))]:
                    a[3] += W['wk'] * v; a[4] += W['wk']
        # (deck-end nodes are not merged: each way meeting a deck either rides onto it or passes below)
        # (w18: a measured street gives the height, and with it the sidewalks that lie on it; other paths that meet them follow. One that ends
        # at a wall read half its height and took the end of Passage des Saugettes 2.3 m up)
        node_h = {n: a[3] / a[4] if a[4] else a[0] / a[1] for n, a in node_acc.items() if a[2] >= 2 and n not in bridge_node_y}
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
            # (w13, Pont Bessieres: the smoothed profile runs through the DTM cliff at the abutment, 2.6 m
            # under the deck, while the raw ground at the end node meets it: either counts)
            for nid, sn in zip(W['nodes'], W['snode']):
                if nid in bridge_node_y and (nid in PINNED_DECK_ENDS or min(
                        abs(bridge_node_y[nid] - float(np.interp(sn, W['ss'], W['dref']))),
                        abs(bridge_node_y[nid] - float(np.interp(sn, W['ss'], W['d0'])))) < 2.5):
                    flat_ = PIN_DECK_FLAT if nid in PINNED_DECK_ENDS else BRIDGE_FLAT
                    near = np.abs(W['ss'] - sn) <= flat_
                    cs.extend(W['ss'][near]); cv.extend(bridge_node_y[nid] - W['p'][near])
                    # the MAX_DEV band around dref widens to reach the deck, tapering at the way's grade
                    taper = W['g'] * np.maximum(np.abs(W['ss'] - sn) - flat_, 0.0)
                    W['hi_b'] = np.maximum(W['hi_b'], bridge_node_y[nid] + 0.01 - taper)
                    W['lo_b'] = np.minimum(W['lo_b'], bridge_node_y[nid] - 0.01 + taper)
            if not cs:
                continue
            o = np.argsort(cs, kind='stable')
            cs = np.asarray(cs)[o]; cv = np.asarray(cv)[o]
            W['p'] = W['p'] + np.interp(W['ss'], *local_corrections(cs, cv, W['g']))
            if it < 2:
                W['p'] = lipschitz_mid(W['p'], W['g'], DS)
                if np.any(W['need'] > W['p']):
                    W['p'] = lipschitz_raise(np.maximum(W['p'], W['need']), W['g'], DS)
            W['p'] = np.clip(W['p'], W['lo_b'], W['hi_b'])
    print(f'junctions: {len(node_h)} shared nodes ({time.time() - t0:.1f}s)')
    for W in ways:   # diagnostics: CC_TRACE=<way id>,... prints the profile after the junction pass
        if str(W['id']) in os.environ.get('CC_TRACE', '').split(','):
            print('trace', W['id'], 'g', round(W['g'], 3), 'p', np.round(W['p'][::2], 1).tolist(), 'dref', np.round(W['dref'][::2], 1).tolist())

    # --- 4. splat cross-sections
    # Pass 1: per way, the vertices within reach, their blend weight and target height.
    # Pass 2: per vertex, the dominant way (max weight × width) sets the level; ways whose target
    # differs by more than MIX_TOL (crossing at another level, e.g. stairs passing under) are ignored,
    # the rest are width-weighted averaged.
    splats, doms = [], []
    behind = np.zeros(rows * cols, bool)
    freed = (raw.reshape(rows, cols) - H0 > FREED).ravel()
    release = np.zeros(rows * cols, bool)
    riding = np.zeros(rows * cols, bool)
    claim = np.zeros(rows * cols, bool)
    ring, inside = np.zeros(rows * cols, bool), np.zeros(rows * cols, bool)   # corners of a street's cells; vertices on a way itself
    ringT, ringE = np.zeros(rows * cols), np.full(rows * cols, np.inf)        # ...that street's level there (of the nearest one)
    best = np.full(rows * cols, -np.inf); bestT = np.zeros(rows * cols); bestG = np.zeros(rows * cols)
    bestW = np.full(rows * cols, -1, np.int64)
    for wi, W in enumerate(ways):
        band = W['band']
        R = max(W['hw'] if band is None else max(-band[0].min(), band[1].max()), CORE_MIN - CORE_PAD) + CORE_PAD + BLEND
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
        reach = np.full(shp, W['hw']) if band is None else np.where(uv < 0, -np.interp(sv, W['ss'], band[0]), np.interp(sv, W['ss'], band[1]))
        core = np.maximum(reach + CORE_PAD, CORE_MIN)
        m = dist <= core + BLEND
        if not m.any():
            continue
        reach, core = reach[m], core[m]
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
        if band is not None:   # flat up to the back of the pavements, also where a bank or a house begins right behind them
            on = np.isin(flat, band_corners(grid, W, cols)) & (dev <= BAND_DEV)
            wgt = np.where(on, 1.0, wgt)
            riding[flat[on]] = ring[flat[on]] = True
            near = on & (dist[m] - reach < ringE[flat])
            ringE[flat[near]], ringT[flat[near]] = (dist[m] - reach)[near], tgt[near]
        # a way passing well below a deck may reshape the ground under it (its own riding cells)
        on_d = must & deck_m.ravel()[flat]
        under = on_d & (tgt < deck_y.ravel()[flat] - UNDER_DECK)
        release[flat[under]] = True
        claim[flat[on_d & (np.abs(tgt - deck_y.ravel()[flat]) < 1.5)]] = True   # a way meets the deck here
        riding[flat[must]] = True
        okv = (dev <= VALID_DEV) | ((wgt >= 0.999) & (dev <= CORE_DEV)) | (must & (dev <= MUST_DEV))
        # nor does it write across a wall that is known to stand there
        seg = (grid.x0 + (ii + i0) * grid.res, grid.z0 + (jj + j0) * grid.res, np.interp(sv[m], sn, pts[:, 0]), np.interp(sv[m], sn, pts[:, 1]))
        okv &= ~known.across(*seg)
        gate = known.across(*seg, mouths=True)
        behind[flat[gate]] = True
        # across a headwall only downwards: the street writes the first cells behind it, a path above the mouth none in
        # front of it (Riponne: the terrace's sidewalk stood as a ridge in the car park's entry)
        okv &= ~(gate & (tgt > base.ravel()[flat] + OVER_MOUTH))
        okv &= ~(freed[flat] & (tgt > H0.ravel()[flat] + UP_THERE))      # (w19: the Route Hélène-Monastier stood 0.8 m too high before the Grand-Pont, pulled up by the pavement on it)
        flat, wgt, tgt, dev = flat[okv], wgt[okv], tgt[okv], dev[okv]
        # dominant way: the one whose edge (centreline distance - half-width) is nearest; a
        # sidewalk below a street wall keeps its own level on its side of the wall
        edge = dist[m][okv] - reach[okv]
        inside[flat[edge <= 0]] = True
        dom = 100.0 - edge + 1e-3 * W['wk']
        if W['kind'] not in STREET_KINDS:
            dom += LINE_PULL * np.isin(flat, line_corners(grid, W, cols))
        upd = dom > best[flat]
        best[flat[upd]] = dom[upd]; bestT[flat[upd]] = tgt[upd]; bestG[flat[upd]] = W['g']; bestW[flat[upd]] = wi
        splats.append((flat, wgt, tgt, W['wk'])); doms.append((wi, dom))
    # the first cells behind a tunnel's headwall follow the street in front, but not where a path runs above the mouth
    # (Montbenon: 19 m above it, with a pit in it)
    over = np.full(rows * cols, -np.inf); T0 = bestT.copy()
    for (wi, dom), (flat, wgt, tgt, _) in zip(doms, splats):
        k = behind[flat] & (wgt >= 0.999) & (tgt > T0[flat] + OVER_MOUTH) & (dom > over[flat])
        over[flat[k]] = dom[k]; bestT[flat[k]] = tgt[k]; bestG[flat[k]] = ways[wi]['g']; bestW[flat[k]] = wi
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
    own = bestW.reshape(rows, cols)
    street = np.array([W['kind'] in STREET_KINDS for W in ways] + [False])[own]
    trail = np.array([W['kind'] in TRAILS and not W['side'] and not W['steps'] for W in ways] + [False])[own]
    # (a path right behind the pavement has corners in common with it: where it has set one to a level of its own, that one leads nobody)
    lead = (ring & (np.abs(T.ravel() - ringT) < LEAD_TOL)).reshape(rows, cols)
    if SNAP_DIR: np.save(os.path.join(SNAP_DIR, 'T0.npy'), T); np.save(os.path.join(SNAP_DIR, 'own.npy'), np.array([W['id'] for W in ways] + [0])[own])
    wall_edges, steps_ = known.edges(grid), step_edges(grid, H0)
    pairs = ridden(grid, ways, cols)
    # (a way may climb one: not between two vertices of one way, nor where a rider goes from one way onto the next, a path onto its stair)
    a, b = steps_[:, 0] * cols + steps_[:, 1], (steps_[:, 0] + steps_[:, 2]) * cols + steps_[:, 1] + steps_[:, 3]
    rides = np.isin(np.minimum(a, b) * rows * cols + np.maximum(a, b), np.minimum(*pairs[:2]) * rows * cols + np.maximum(*pairs[:2]))
    between = steps_[(own.ravel()[a] != own.ravel()[b]) & ~rides]
    T = lipschitz2d(T, M, G, grid.res, LIP_MAX, own=own, brk_other=np.where(street, WAY_BREAK, EDGE_BREAK), walls=np.concatenate([wall_edges, between]),
                    lead=lead, pairs=pairs, bank=np.where(trail & (own >= 0), H0, np.nan))
    T2 = to_survey(T, Wmax > 1e-3, gb_street.height(*np.meshgrid(grid.x0 + grid.res * np.arange(cols), grid.z0 + grid.res * np.arange(rows))),
                   own >= 0, grid, pairs, inside.reshape(rows, cols), ring.reshape(rows, cols))
    print(f'to the survey: {int((T - T2 > 0.05).sum())} vertices lowered, {int((T2 - T > 0.05).sum())} raised, most {np.abs(T2 - T).max():.2f} m')
    if SNAP_DIR: np.save(os.path.join(SNAP_DIR, 'T.npy'), T); np.save(os.path.join(SNAP_DIR, 'T2.npy'), T2); np.save(os.path.join(SNAP_DIR, 'Wmax.npy'), Wmax)
    T = T2
    Hn = base + Wmax * (T - base)
    print(f'splat ({time.time() - t0:.1f}s)')

    # --- 5. constraints
    Hn = np.maximum(Hn, low_ok)
    # inside a footprint: only the first ring of vertices, and only where they carry a way's riding cells
    Hn = np.where(bld_edge & ~riding.reshape(rows, cols), H0, Hn)
    Hn = np.where(~lake_m, np.maximum(Hn, lake + LAKE_PAD + 0.01), Hn)
    Hn[frozen] = H0[frozen]

    snap('00-H0', H0); snap('05-splat', Hn)
    if SNAP_DIR:
        np.save(os.path.join(SNAP_DIR, 'riding.npy'), riding.reshape(rows, cols)); np.save(os.path.join(SNAP_DIR, 'bld.npy'), bld_m)
    # --- 6. repair: where a way's realised centreline still steps > 0.3 m (two levels meeting in one
    # 2 m cell, a neighbour's blend), set the corners of its riding cells there to its own profile.
    # Narrow / minor ways first, so wider streets win where they share cells.
    fixable = ~(frozen | lake_m)
    nrep = repair(grid, Hn, base, ways, fixable, low_ok, passes=REPAIR_PASSES, known=known, own=bestW)
    print(f'repair: {nrep} vertex updates ({time.time() - t0:.1f}s)')

    # --- 7. surface polish (Wave 4c): ramps, terrace, smoothing of the free cells, despike
    laid = ndimage.binary_dilation(np.abs(H0 - raw.reshape(rows, cols)) > 0.05, np.ones((3, 3)))   # survey_fixes: another ground than the survey's
    riding2 = riding.reshape(rows, cols)
    landmarks = []
    with open(os.path.join(ROOT, 'public', 'data', 'landmarks', 'landmarks.json')) as f:
        landmarks = json.load(f)['landmarks']
    anchors = np.zeros((rows, cols), bool)
    ramp_band = np.zeros((rows, cols), bool)
    ramp_lm = set()
    ramp_dist = np.full((rows, cols), np.inf)   # where two ramps meet, the nearer one
    for name, chain, lm_id, levels in RAMPS:
        pts = polish.chain_ways(roads['ways'], chain)
        if len(pts) < 2:
            continue
        R = RAMP_CORE + RAMP_BLEND
        sl, dist, S, L = polish.project_polyline(grid, pts, R)
        ss, x, z, _ = densify(pts, 1.0)
        tx = np.gradient(x); tz = np.gradient(z); tl = np.hypot(tx, tz) + 1e-9
        nx, nz = -tz / tl, tx / tl
        u = np.linspace(-1.5, 1.5, 7)
        raw = np.median(grid.height(x[:, None] + u * nx[:, None], z[:, None] + u * nz[:, None]), axis=1)
        fix = None
        # a junction with an earlier ramp: start from the height already there
        for k in (0, -1):
            jj, ii = grid.nearest(x[k], z[k])
            if anchors[jj, ii]:
                fix = (ss[k], float(grid.height(x[k], z[k], Hn)))
        lm = next((l for l in landmarks if l['id'] == lm_id), None)
        if lm is not None:
            d = np.hypot(x - lm['x'], z - lm['z'])
            k = int(np.argmin(d))
            if d[k] <= RAMP_CORE:
                fix = (ss[k], lm['y']); ramp_lm.add(lm_id)
        P = polish.ramp_profile(ss, raw, sigma=RAMP_SIGMA, fix=fix)
        if levels:
            at = [ss[int(np.argmin(np.hypot(x - q[0], z - q[1])))] for q in levels]
            P = np.interp(ss, at, [q[2] for q in levels])
        tgt = np.interp(S, ss, P)
        w = np.clip(1 - (dist - RAMP_CORE) / RAMP_BLEND, 0, 1)
        w = w * w * (3 - 2 * w)
        ok = ~frozen[sl] & ~lake_m[sl]
        # not beyond a wall beside the stairs (w17: the garden terrace above the covered Escaliers du Marché sank 2 m towards them)
        X, Z = np.meshgrid(grid.x0 + np.arange(cols)[sl[1]] * grid.res, grid.z0 + np.arange(rows)[sl[0]] * grid.res)
        band = w > 0
        line = np.interp(S[band], ss, x), np.interp(S[band], ss, z)
        band[band] = ~(known.across(X[band], Z[band], *line) | known.across(X[band], Z[band], *line, mouths=True))
        # nor past its foot: there the passage goes on under the street, which sank by 1.4 m when the headwall moved into the stair (w19)
        band &= (X - pts[0][0]) * (pts[1][0] - pts[0][0]) + (Z - pts[0][1]) * (pts[1][1] - pts[0][1]) > 0
        ok &= band & (dist < ramp_dist[sl])
        ramp_dist[sl] = np.where(ok, dist, ramp_dist[sl])
        w = np.where(ok, w, 0.0)
        Hn[sl] = Hn[sl] + w * (tgt - Hn[sl])
        anchors[sl] |= ok & (dist <= RAMP_CORE)
        ramp_band[sl] |= ok & (w > 0)
        g = np.abs(np.diff(P)) / np.diff(ss)
        print(f'ramp {name}: {L:.0f} m, {P[0]:.2f} -> {P[-1]:.2f}, max grade {g.max():.2f}')
    # terraces: a platform at its real (upper) level up to the retaining wall line
    for name, wall, close in TERRACES:
        poly = Polygon(list(wall) + list(close))
        if not poly.is_valid:
            poly = poly.buffer(0)
        sl, inn = rasterize_window(grid, poly)
        sl2, dwall, _, _ = polish.project_polyline(grid, np.asarray(wall, float), TERRACE_REACH)
        tmp = np.zeros((rows, cols), bool); tmp[sl] = inn
        near = np.zeros((rows, cols), bool); near[sl2] = dwall <= TERRACE_REACH
        cand = tmp & near & ~frozen & ~lake_m & ~anchors
        if not cand.any():
            continue
        hv = H0[cand]
        top = np.percentile(hv, 90)
        lvl = float(np.median(hv[hv >= top - TERRACE_LEVEL_BAND]))
        up = cand & (Hn < lvl - 0.1)
        Hn = np.where(up, lvl, Hn)
        anchors |= cand & (np.abs(Hn - lvl) <= TERRACE_LEVEL_BAND)
        print(f'terrace {name}: level {lvl:.2f}, {int(up.sum())} cells raised (max {float((lvl - H0[up]).max()) if up.any() else 0:.1f} m)')
    core = (Wmax >= 0.999) | riding2
    touched = np.abs(Hn - H0) > 0.05
    reach = ndimage.binary_dilation(touched, iterations=SMOOTH_REACH)
    # the first ring of vertices inside a footprint (hidden by the walls) follows the ground outside,
    # down to the buried wall foot: no mound of under-building DTM in front of the wall
    # the shoulder ring next to a way's flat core keeps the conditioned blend (riders drift wide)
    shoulder = ndimage.binary_dilation(core, structure=np.ones((3, 3), bool)) & (Wmax > 0.5)
    dom = reach & ~frozen & ~lake_m & ~core & ~shoulder & ~anchors & (~bld_m | (bld_edge & ~riding2))
    dom |= ramp_band & ~anchors & ~frozen & ~bld_m
    src = ~(bld_m & ~bld_edge)
    # (w19) smoothed is what the steps above changed, not the ground: averaging the ground itself wore down every bank, terrace edge and
    # street side within 8 m of a way, by 0.33 m on average, and left kinks where it stopped. Inside a footprint the survey is no guide.
    no_cross = np.concatenate([wall_edges, steps_])
    Hs = polish.smooth_free(Hn, dom, iters=SMOOTH_ITERS, brk=SMOOTH_BRK, src=src, walls=no_cross)
    Cs = polish.smooth_free(Hn - H0, dom & ~bld_m, iters=CHANGE_ITERS, brk=CHANGE_BRK, src=~bld_m, walls=no_cross)
    Hs = np.where(dom & ~bld_m & ~ramp_band, H0 + Cs, Hs)
    Hs = np.clip(Hs, Hn - SMOOTH_MAX, Hn + SMOOTH_MAX)
    # open ground: both surveys show it at the same level, so nothing there is a building's bump in the bare-earth one
    X_, Z_ = np.meshgrid(grid.x0 + grid.res * np.arange(cols), grid.z0 + grid.res * np.arange(rows))
    with np.errstate(invalid='ignore'):
        open_ = np.abs(surface(X_, Z_) - H0) < OPEN_TOL
    print(f'smooth: {int(dom.sum())} free cells, mean |change| {float(np.abs(Hs - Hn)[dom].mean()):.2f} m')
    Hn = Hs
    editable = reach & ~frozen & ~lake_m & ~riding2 & ~anchors & ~bld_m & ~open_
    Hn, nsp = polish.despike(Hn, editable, tau=SPIKE_TAU)
    print(f'despike: {nsp} cells ({time.time() - t0:.1f}s)')
    Hn = np.maximum(Hn, low_ok)
    Hn = np.where(bld_edge & ~riding2, np.minimum(Hn, H0 + 1.0), Hn)
    Hn = np.where(~lake_m, np.maximum(Hn, lake + LAKE_PAD + 0.01), Hn)
    Hn[frozen] = H0[frozen]

    snap('07-polish', Hn)
    made = Made(Hn)
    # --- 7b. under the bridges (Wave 8): swissALTI3D interpolates across some bridges, so the bare earth
    # rises into the arches (Grand-Pont west half). Lower it to the true ground: the ways passing under
    # (their profile), else a harmonic valley floor from the open ground around the deck; abutments and
    # ground meeting the deck keep an embankment slope. Piers are drawn down to the ground at runtime.
    hard = bld_m | lake_m
    # where riders can leave a deck sideways (railing gaps: a way joins the deck there) or off its end,
    # the ground stays as it is within CARVE_GUARD (it slopes away from there at CARVE_SLOPE)
    guard = np.zeros((rows, cols), bool)
    # a gap or end landing on another deck (deck to deck, e.g. the footbridge onto the Grand-Pont) needs none
    dk_ids, dk_geo = [], []
    for d in bridges['decks']:
        a = np.asarray(d['pts'], float)
        if len(a) < 2:
            continue
        w = a[:, 3].min() if a.shape[1] > 3 else float(d.get('width') or 2.0)
        dk_ids.append(d['id']); dk_geo.append(LineString(a[:, :2]).buffer(w / 2, cap_style='flat'))
    dk_tree = shapely.STRtree(dk_geo)

    exact_ids = {s_['id'] for s_ in bridges['structures'] if s_.get('exact')} | {d['id'] for d in bridges['decks'] if d.get('exact')}

    def other(k, own):
        # (w16) the slab, the way and the approach of a surveyed deck are no other decks: its street sank 2 m at its end
        if own not in exact_ids:
            return dk_ids[k] != own
        a, b = (str(i).split('/')[-1].split('-')[0] for i in (dk_ids[k], own))
        return a != b and not str(dk_ids[k]).startswith('approach/')

    def on_other_deck(xs, zs, own):
        pts = [Point(x, z) for x, z in zip(xs, zs)]
        on = [any(other(k, own) for k in dk_tree.query(p_.buffer(0.5), predicate='intersects')) for p_ in pts]
        return np.mean(on) >= 0.7   # (the decks overlap along most of the gap: riders cross deck to deck)
    # ...outside the deck colliders (deck_core: > one cell inside a deck's edge, riders are carried there)
    deck_core = np.zeros((rows, cols), bool)
    for d in bridges['decks']:
        a = np.asarray(d['pts'], float)
        for k in range(len(a) - 1):
            w = float(min(a[k, 3], a[k + 1, 3])) if a.shape[1] > 3 else float(d.get('width') or 2.0)
            if w / 2 <= grid.res:
                continue
            seg = LineString(a[k:k + 2, :2])
            if seg.length < 1e-6:
                continue
            r_ = rasterize_window(grid, seg.buffer(w / 2 - grid.res, cap_style='flat'))
            if r_ is not None:
                deck_core[r_[0]] |= r_[1]
    for st_ in bridges['structures']:
        a = np.asarray(st_['stations'], float).reshape(-1, 5)
        if len(a) < 2 or not st_.get('gaps'):
            continue
        sa = np.r_[0, np.cumsum(np.hypot(np.diff(a[:, 0]), np.diff(a[:, 1])))]
        tx = np.gradient(a[:, 0]); tz = np.gradient(a[:, 1]); tl = np.hypot(tx, tz) + 1e-9
        nx, nz = -tz / tl, tx / tl
        for side, s0, s1 in st_['gaps']:
            ss_ = np.linspace(s0, s1, max(2, int((s1 - s0) / 0.5) + 1))
            u = np.interp(ss_, sa, a[:, 3] if side < 0 else a[:, 4])
            gx = np.interp(ss_, sa, a[:, 0]) + np.interp(ss_, sa, nx) * u
            gz = np.interp(ss_, sa, a[:, 1]) + np.interp(ss_, sa, nz) * u
            if on_other_deck(gx, gz, st_['id']):
                continue
            r_ = rasterize_window(grid, LineString(np.c_[gx, gz]).buffer(EXACT_GUARD if st_.get('exact') else CARVE_GUARD))
            if r_ is not None:
                guard[r_[0]] |= r_[1]
    # (w16) a deck that ends at a house door or a gate: nobody comes off it there
    shut = [np.asarray(st_['stations'], float).reshape(-1, 5)[k, :2] for st_ in bridges['structures'] for k in (0, -1)
            if (st_.get('ends') or ('', ''))[k]]
    for d in bridges['decks']:
        a = np.asarray(d['pts'], float)
        if len(a) < 2:
            continue
        for e in (a[0], a[-1]):
            if any(np.hypot(*(e[:2] - p_)) < 1.0 for p_ in shut) or on_other_deck([e[0]], [e[1]], d['id']):
                continue
            r_ = rasterize_window(grid, Point(e[0], e[1]).buffer(EXACT_GUARD if d['id'] in exact_ids else CARVE_GUARD))
            if r_ is not None:
                guard[r_[0]] |= r_[1]
    # ...and next to the riding surface of ground ways at deck level (approaches, ways along the deck):
    # riders drift a metre or two off their way
    idx_ = ndimage.distance_transform_edt(~deck_m, return_distances=False, return_indices=True)
    # (at gaps and ends only ground still near deck level catches a rider; lower ground may go on down)
    guard &= Hn > deck_y[idx_[0], idx_[1]] - CARVE_CLEAR
    near_lvl = riding2 & (np.abs(Hn - deck_y[idx_[0], idx_[1]]) < 1.5)
    guard |= ndimage.binary_dilation(near_lvl, structure=np.ones((3, 3), bool), iterations=CARVE_DRIFT)
    # (w20) ends of decks that lie on the ground (joints.SOLID): solid up to the joint, behind it open from edge to edge
    lying = joints.solid(bridges['structures'])
    for deck_, _, _ in lying:
        sl, inn = rasterize_window(grid, deck_)
        deck_core[sl] |= inn
    guard &= ~deck_core
    keep = hard | claim.reshape(rows, cols) | guard
    lies = np.zeros((rows, cols), bool)
    for _, part_, level_ in lying:
        sl, inn = rasterize_window(grid, part_)
        inn = inn & ~hard[sl]
        lies[sl] |= inn
        Z_, X_ = np.meshgrid(grid.z0 + grid.res * np.arange(rows)[sl[0]], grid.x0 + grid.res * np.arange(cols)[sl[1]], indexing='ij')
        keep[sl] |= inn
        Hn[sl] = np.where(inn, level_(X_, Z_), Hn[sl])
    # (w14) decks lifted over a bump of the survey by build_roads.py: carving the bump away under them lowered the deck,
    # which brought the bump back at the next bake (footbridge at Place du Tunnel, 3.3 m)
    for d in bridges['decks']:
        if str(d['id']).split('/')[-1] in NO_CARVE:
            a = np.asarray(d['pts'], float)
            r_ = rasterize_window(grid, LineString(a[:, :2]).buffer(4.0, cap_style='flat'))
            if r_ is not None:
                keep[r_[0]] |= r_[1]
    # a near-vertical retaining face under the deck, but a gentle embankment next to the riding surface
    # of a way passing below the deck (no new ledge or pier across it)
    slope_m = np.where(ndimage.binary_dilation(riding2 & ~near_lvl, structure=np.ones((3, 3), bool), iterations=1),
                       CARVE_SLOPE_WAY, CARVE_SLOPE)
    if os.environ.get('CC_NO_CARVE'):   # A/B runs: the heightfield without this stage
        deck_m_c = np.zeros_like(deck_m)
    else:
        deck_m_c = deck_m
    # (w19) ground the laser saw under the edge of a low deck is no fill: under_decks.py
    with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'under_decks.json')) as f:
        seen_ = np.array(json.load(f)['seen'])
    sj, si = (np.round((seen_[:, k] - o) / grid.res).astype(int) for k, o in ((1, grid.z0), (0, grid.x0)))
    real = np.zeros((rows, cols), bool)
    real[sj, si] = np.abs(Hn[sj, si] - seen_[:, 2]) < 0.8
    Hc, carved, _ = polish.carve_under_decks(Hn, deck_m_c, deck_y, keep, hard, release.reshape(rows, cols),
                                             lake + LAKE_PAD + 0.01, clear=CARVE_CLEAR, slope=slope_m, seen=real)
    carve_stats = []
    for st_ in bridges['structures']:
        a = np.asarray(st_['stations'], float).reshape(-1, 5)
        if len(a) < 2:
            continue
        tx = np.gradient(a[:, 0]); tz = np.gradient(a[:, 1]); tl = np.hypot(tx, tz) + 1e-9
        nx, nz = -tz / tl, tx / tl
        poly = Polygon(list(zip(a[:, 0] + nx * a[:, 3], a[:, 1] + nz * a[:, 3])) +
                       list(zip(a[::-1, 0] + nx[::-1] * a[::-1, 4], a[::-1, 1] + nz[::-1] * a[::-1, 4]))).buffer(0.5)
        r_ = rasterize_window(grid, poly)
        if r_ is None:
            continue
        sl, inn = r_
        c_ = carved[sl] & inn
        if c_.any():
            dz = (Hn - Hc)[sl][c_]
            carve_stats.append(dict(id=st_['id'], name=st_.get('name'), cells=int(c_.sum()),
                                    meanDrop=round(float(dz.mean()), 2), maxDrop=round(float(dz.max()), 2)))
    print(f'under decks: {int(carved.sum())} cells lowered, mean {float((Hn - Hc)[carved].mean()) if carved.any() else 0:.2f} m, '
          f'max {float((Hn - Hc)[carved].max()) if carved.any() else 0:.2f} m, {len(carve_stats)} structures')
    for c_ in sorted(carve_stats, key=lambda c: -c['cells']):
        print(f"  {c_['id']:24} {str(c_['name'])[:24]:24} {c_['cells']:5d} cells, mean {c_['meanDrop']:.1f} m, max {c_['maxDrop']:.1f} m")
    # (w16) a surveyed deck that runs along a wall, inside the footprint of the building: the DTM has its roof there, 4 m over
    # the deck (Passerelle du Grand-Pont beside the Parking Saint-François)
    side, by_deck = np.zeros((rows, cols), bool), np.zeros((rows, cols), bool)
    for st_ in bridges['structures']:
        a = np.asarray(st_['stations'], float).reshape(-1, 5)
        if not st_.get('exact') or len(a) < 2:
            continue
        for k in range(len(a) - 1):
            seg = LineString(a[k:k + 2, :2])
            r_ = rasterize_window(grid, seg.buffer((a[k, 4] - a[k, 3]) / 2 + DECK_SIDE)) if seg.length > 1e-6 else None
            if r_ is None:
                continue
            sl, inn = r_
            up = inn & (bld_m & ~riding2)[sl] & (Hc[sl] > min(a[k, 2], a[k + 1, 2]) - 1.0)
            side[sl] |= up
            by_deck[sl] |= inn
            # and nothing pokes through the slab, away from the ends where riders come off it
            on = rasterize_window(grid, seg.buffer((a[k, 4] - a[k, 3]) / 2 + 0.5 * grid.res))
            if on is not None and str(st_['id']).split('/')[-1] not in NO_CARVE:
                # (w17: nor behind them: the buffers' round ends took the Grand-Pont's pavement away before the Passerelle Lucy-Dutoit)
                jj, ii = np.mgrid[on[0]]
                X_, Z_ = grid.x0 + ii * grid.res, grid.z0 + jj * grid.res
                onto = on[1].copy()
                for p, q in ((a[0], a[1]), (a[-1], a[-2])):
                    off = (X_ - p[0]) * (q[0] - p[0]) + (Z_ - p[1]) * (q[1] - p[1]) <= 0
                    onto &= ~(off & (np.hypot(X_ - p[0], Z_ - p[1]) < (p[4] - p[3]) / 2 + grid.res))
                side[on[0]] |= onto & ~guard[on[0]] & (Hc[on[0]] > min(a[k, 2], a[k + 1, 2]) - 0.3)
    side &= ~lies      # (but for the ends that lie on the ground: SUNK under a sloping deck is less than that)
    if side.any():
        low = ndimage.minimum_filter(np.where(lake_m, np.inf, Hc), size=2 * int(round(12.0 / grid.res)) + 1)
        print(f'beside surveyed decks: {int(side.sum())} cells of building roofs taken out of the ground')
        Hc = np.where(side, np.minimum(Hc, np.maximum(low, np.where(np.isfinite(wall_floor), wall_floor, -np.inf))), Hc)
        carved |= side
    Hc_drop = Hn - Hc
    Hn = Hc
    carved_near = ndimage.binary_dilation(carved, iterations=2)

    snap('07b-carve', Hn)
    made.stage(Hn)
    # --- pins: points other layers baked from the original heightfield keep it (docks y, dock spawn +
    # the 20 m start line, landmark y); original within PIN_R0, smooth blend out to PIN_R1
    # --- 8. quay promenades (Wave 4d): the land side of every quay wall (pipeline/water/build_quays.py)
    # is level up to the wall; build_quays.py re-reads this heightfield for the coping height
    qf = os.path.join(ROOT, 'public', 'data', 'water', 'quays.bin.gz')
    wmf = os.path.join(ROOT, 'public', 'data', 'water', 'meta.json')
    quay_m = np.zeros((rows, cols), bool)
    quay_seg = sdw = quay_protect = None
    if os.path.exists(qf) and os.path.exists(wmf):
        q = np.frombuffer(gzip.decompress(open(qf, 'rb').read()), '<i2').reshape(-1, 5).astype(float)
        with open(wmf) as f:
            wm = json.load(f)
        q = q[:len(q) - wm.get('quays', {}).get('measured', 0)]   # (w19) the measured edges have their own levels: path_levels.lay()
        raw = np.frombuffer(gzip.decompress(open(os.path.join(ROOT, 'public', 'data', 'water', wm['file']), 'rb').read()), np.uint8)
        sdw = (raw.reshape(wm['rows'], wm['cols']).astype(float) - wm['encoding']['offset']) / wm['encoding']['scale']
        if sdw.shape == (rows, cols):
            keep_out = bld_m | deck_m | anchors
            # trees at the water's edge must stay on land (their cells are never lowered)
            protect = np.zeros((rows, cols), bool)
            tf = os.path.join(ROOT, 'public', 'data', 'trees', 'trees.bin.gz')
            if os.path.exists(tf):
                ta = stems(tf)
                ti = np.rint((ta[:, 0] - grid.x0) / grid.res).astype(int)
                tj = np.rint((ta[:, 1] - grid.z0) / grid.res).astype(int)
                okt = (ti >= 1) & (tj >= 1) & (ti < cols - 1) & (tj < rows - 1)
                protect[tj[okt], ti[okt]] = True
                protect = ndimage.binary_dilation(protect, iterations=2)
            # …nor next to a way's riding surface (a quay-side path must not end up in the water)
            protect |= riding2
            Hq_, quay_m = polish.quay_promenade(grid, Hn, q[:, :4] * 0.05, sdw, keep_out, lake, soft=core,
                                                  protect=protect)
            quay_seg, quay_protect = q[:, :4] * 0.05, protect & ~riding2
            print(f'quays: {len(q)} wall segments, {int(quay_m.sum())} promenade cells, '
                  f'mean |change| {float(np.abs(Hq_ - Hn)[quay_m].mean()) if quay_m.any() else 0:.2f} m, '
                  f'{int((quay_m & lake_m).sum())} low shore cells raised')
            Hn = Hq_

    snap('08-quays', Hn)
    made.stage(Hn)
    # --- 9. building feet (Wave 9): the DTM inside a footprint (a hillside, a bank) must not rise out of
    # the triangles that cross a wall onto the pavement (mounds against facades, pyramids in windows).
    # The vertices within WALL_RING cells inside a footprint follow the ground just outside the nearest
    # wall (+ WALL_RISE per cell inwards): lower on the downhill side, raised (hidden) on the uphill side;
    # never below the buried wall foot. Passages (a way's riding cells) keep their level.
    din, (wj, wi) = ndimage.distance_transform_edt(bld_m, return_indices=True)
    ring_in = bld_m & (din <= WALL_RING) & ~riding2 & ~lake_m & ~by_deck
    # parked cars were validated on the ground beside them (public/data/traffic/parked.json)
    pf = os.path.join(ROOT, 'public', 'data', 'traffic', 'parked.json')
    if os.path.exists(pf):
        with open(pf) as f:
            ca = np.asarray(json.load(f).get('cars', []), float).reshape(-1, 4)
        if len(ca):
            cj, ci = grid.nearest(ca[:, 0] / 10, ca[:, 1] / 10)
            car_m = np.zeros((rows, cols), bool); car_m[cj, ci] = True
            ring_in &= ~ndimage.binary_dilation(car_m, structure=np.ones((3, 3), bool), iterations=3)
    h_out = Hn[wj, wi]
    tgt_in = h_out + WALL_RISE * np.maximum(din - 1.0, 0.0)
    tgt_in = np.maximum(tgt_in, np.where(np.isfinite(wall_floor[wj, wi]), wall_floor[wj, wi], -np.inf))
    tgt_in = np.maximum(tgt_in, lake + LAKE_PAD + 0.01)
    # only real mounds (> WALL_MOUND above the pavement) and trenches (> WALL_TRENCH below it)
    # a drop over WALL_CLIFF is a building on a cliff edge (Rue du Grand-Pont), not a mound: lowering
    # its inner ring would notch the cliff top in a saw-tooth
    if os.environ.get('CC_NO_FEET'):
        ring_in[:] = False
    ring_in &= ((Hn - tgt_in > WALL_MOUND) & (Hn - tgt_in <= WALL_CLIFF)) | (tgt_in - Hn > WALL_TRENCH)
    Hn = np.where(ring_in, tgt_in, Hn)
    print(f'building feet: {int(ring_in.sum())} ring cells, {int((ring_in & (np.abs(tgt_in - H0) > 0.3)).sum())} moved > 0.3 m')

    snap('09-feet', Hn)
    made.stage(Hn, False)
    # --- 10. open metro bed (Wave 9): the track's level is the DTM minimum across a 2.4 m band (smoothed),
    # so a bank between the rails can stand above the sleepers (M2 north of Délices). Lower the ground
    # under open, at-grade track (flag 1 set, bridge 2 / covered 4 clear) to the track level - MB_SINK
    # within MB_HALF, then a MB_SLOPE side slope. M2 only, drops up to MB_MAX; buildings, lake and riding
    # cells untouched.
    mf = os.path.join(ROOT, 'public', 'data', 'metro', 'metro.json')
    if os.path.exists(mf):
        # MB_SINK 0: the metro bakes its track at the band minimum, so the bed at track level is a fixed
        # point of the metro re-bake (a sink would lower the track a little more on every round)
        MB_HALF, MB_SINK, MB_SLOPE, MB_REACH, MB_MAX, MB_CORE = 2.0, 0.0, 1.0, 4.0, 2.5, 1.0
        MB_BALLAST = 1.6  # a footway's riding corners this close to the centreline (slopes-w10-04) drop too
        with open(mf) as f:
            mlines = json.load(f).get('lines', [])
        mb_t = np.full((rows, cols), np.inf); mb_c = np.full((rows, cols), np.inf)
        mb_r = np.full((rows, cols), np.inf)   # the ballast itself: no way's riding cell stands on it
        # (w11, slopes-w11-02) the open trench next to a portal (the metro opens tunnel points while the
        # cover is < 5 m, Délices south) may be cut deeper: MB_PORTAL within MB_PORTAL_LEN of a portal
        MB_PORTAL, MB_PORTAL_LEN = 8.5, 60.0  # (w12: the metro grade-limits the opened run, cover reaches 7.9 m)
        mb_cap = np.full((rows, cols), MB_MAX)
        for ln in mlines:
            if ln.get('id') != 'm2':  # M1 runs on streets and in the Flon trench (roads and quays own those)
                continue
            for tr in ln.get('tracks', []):
                P = np.asarray(tr['pts'], float).reshape(-1, 3); fl = tr['flags']
                op = np.array([bool((f & 1) and not (f & 6)) for f in fl])
                sp = np.concatenate([[0.0], np.cumsum(np.hypot(np.diff(P[:, 0]), np.diff(P[:, 1])))])
                tr_ = [i for i in range(1, len(op)) if op[i] != op[i - 1] and not (np.asarray(fl[i - 1:i + 1]) & 2).any()]
                for k in range(len(P) - 1):
                    if not (op[k] and op[k + 1]):
                        continue
                    near_portal = any(min(abs(sp[k] - sp[i]), abs(sp[k + 1] - sp[i])) <= MB_PORTAL_LEN for i in tr_)
                    (ax, az, ay), (bx, bz, by) = P[k], P[k + 1]
                    r = MB_HALF + MB_REACH
                    j0, j1, i0, i1 = grid.window(min(ax, bx) - r, min(az, bz) - r, max(ax, bx) + r, max(az, bz) + r)
                    if j1 < j0 or i1 < i0:
                        continue
                    jj, ii = np.mgrid[j0:j1 + 1, i0:i1 + 1]
                    cx, cz = grid.x0 + ii * grid.res, grid.z0 + jj * grid.res
                    dx, dz = bx - ax, bz - az; L2 = dx * dx + dz * dz or 1e-9
                    t = np.clip(((cx - ax) * dx + (cz - az) * dz) / L2, 0, 1)
                    d = np.hypot(cx - ax - t * dx, cz - az - t * dz)
                    tg = np.where(d <= r, ay + t * (by - ay) - MB_SINK + MB_SLOPE * np.maximum(d - MB_HALF, 0), np.inf)
                    mb_t[j0:j1 + 1, i0:i1 + 1] = np.minimum(mb_t[j0:j1 + 1, i0:i1 + 1], tg)
                    mb_c[j0:j1 + 1, i0:i1 + 1] = np.minimum(mb_c[j0:j1 + 1, i0:i1 + 1],
                                                            np.where(d <= MB_HALF + MB_CORE, tg, np.inf))
                    mb_r[j0:j1 + 1, i0:i1 + 1] = np.minimum(mb_r[j0:j1 + 1, i0:i1 + 1],
                                                            np.where(d <= MB_BALLAST, tg, np.inf))
                    if near_portal:
                        mb_cap[j0:j1 + 1, i0:i1 + 1] = np.where(d <= r, MB_PORTAL, mb_cap[j0:j1 + 1, i0:i1 + 1])
        # a bank more than MB_MAX above the rails is a cover or a portal mouth, not a dune: leave it
        mb_m = (Hn > mb_t) & (Hn - mb_t <= mb_cap) & ~bld_m & ~lake_m & ~riding2
        print(f'metro bed: {int(mb_m.sum())} cells lowered, max {float((Hn - mb_t)[mb_m].max()) if mb_m.any() else 0:.2f} m')
        Hn = np.where(mb_m, mb_t, Hn)
        # the bed's core (within MB_HALF + MB_CORE of the centreline) is re-imposed after stage 12, whose
        # wall banks may stand on it (slopes-w10-04); the core of a cover / portal mouth stays excluded
        mb_core = np.isfinite(mb_c) & (Hn - mb_c <= mb_cap) & ~bld_m & ~lake_m & ~riding2
        mb_core |= np.isfinite(mb_r) & (Hn - mb_r <= mb_cap + 1.0) & ~bld_m & ~lake_m
    else:
        mb_core = None

    snap('10-metro', Hn)
    made.stage(Hn)
    # --- 11. terrace edges (Wave 9, oldtown-14): the heroes' parapets (Esplanade du Château, cathedral
    # terrace) stand on a bank the DTM smooths over ~3 m. Make the edge a step: within TE_REACH of a
    # parapet line, vertices on the high side (signed offset < TE_WALL, the wall's centre) rise to the
    # plateau y; on the low side they drop to the bank TE_REACH out. Buildings and the lake are untouched.
    hf_ = os.path.join(ROOT, 'public', 'data', 'heroes', 'heroes.json')
    if os.path.exists(hf_):
        TE_REACH, TE_WALL = 3.5, 0.35
        with open(hf_) as f:
            parapets = json.load(f).get('parapets', [])
        H_te = Hn.copy(); te_n = 0
        samp = lambda x, z: float(H_te[grid.nearest(np.array([x]), np.array([z]))][0])
        for par in parapets:
            P = np.asarray(par['pts'], float).reshape(-1, 4)
            for k in range(len(P) - 1):
                (ax, ay, az, _), (bx, by, bz, _) = P[k], P[k + 1]
                dx, dz = bx - ax, bz - az; L = np.hypot(dx, dz)
                if L < 1e-6:
                    continue
                nx, nz = dz / L, -dx / L
                mx, mz = (ax + bx) / 2, (az + bz) / 2
                if samp(mx + nx * TE_REACH, mz + nz * TE_REACH) > samp(mx - nx * TE_REACH, mz - nz * TE_REACH):
                    nx, nz = -nx, -nz  # n points to the low side
                j0, j1, i0, i1 = grid.window(min(ax, bx) - TE_REACH, min(az, bz) - TE_REACH,
                                             max(ax, bx) + TE_REACH, max(az, bz) + TE_REACH)
                if j1 < j0 or i1 < i0:
                    continue
                jj, ii = np.mgrid[j0:j1 + 1, i0:i1 + 1]
                cx, cz = grid.x0 + ii * grid.res, grid.z0 + jj * grid.res
                t = ((cx - ax) * dx + (cz - az) * dz) / (L * L)
                s = (cx - ax) * nx + (cz - az) * nz
                inb = (t >= 0) & (t <= 1) & (np.abs(s) <= TE_REACH)
                inb &= ~bld_m[j0:j1 + 1, i0:i1 + 1] & ~lake_m[j0:j1 + 1, i0:i1 + 1]
                if not inb.any():
                    continue
                y = ay + np.clip(t, 0, 1) * (by - ay)
                # low-side bank level: the pre-stage ground TE_REACH beyond the line, per cell
                lx, lz = ax + np.clip(t, 0, 1) * dx + nx * (TE_REACH + 0.5), az + np.clip(t, 0, 1) * dz + nz * (TE_REACH + 0.5)
                lj, li = grid.nearest(lx, lz)
                low = np.minimum(H_te[lj, li], y - 0.5)
                blk = Hn[j0:j1 + 1, i0:i1 + 1]
                hi = inb & (s < TE_WALL)
                # only the bank itself drops: ground still at plateau level on the 'low' side is another
                # terrace (corners, lines along the platform) and stays
                lo = inb & (s >= TE_WALL) & (H_te[j0:j1 + 1, i0:i1 + 1] < y - 0.5)
                new = np.where(hi, np.maximum(blk, y), np.where(lo, np.minimum(blk, low), blk))
                te_n += int((np.abs(new - blk) > 0.05).sum())
                Hn[j0:j1 + 1, i0:i1 + 1] = new
        print(f'terrace edges: {len(parapets)} parapets, {te_n} cell moves')

    snap('11-terrace', Hn)
    made.stage(Hn)
    # --- 12. retaining walls (Wave 9): pipeline/walls/build.py draws a wall face along each line
    # (OSM retaining walls, way-edge banks / drops). Make the ground step there, as in stage 11: within
    # RW_REACH of the line, vertices on the high side (more than RW_OFF behind the face) rise to the
    # wall's high level, the rest drop to its low level. Riding cells, buildings, decks and the lake are
    # untouched, except in RW_RIDE_OK boxes where two levels share grid points (flon-10: the Grand-Pont
    # sidewalk, way 1068999150, beside Ruelle du Grand-Pont / Route Helene-Monastier 3 m lower).
    wf_ = os.path.join(ROOT, 'public', 'data', 'walls', 'walls.json.gz')
    # w12: the ground before any wall touched it, for pipeline/walls/build.py's detection (it used to read
    # the baked height.bin, which already held the last stage 12, so the wall set drifted bake to bake)
    try:
        if DRY:
            raise OSError('dry run')
        np.clip(np.round((Hn - meta['offset']) / meta['scale']), 0, 65535).astype('<u2').tofile(
            os.path.join(ROOT, 'data-raw', 'terrain', 'height.pre-walls.bin'))
    except OSError as e:
        print('pre-walls heightfield not written:', e)
    if os.path.exists(wf_):
        import gzip as gzip_
        RW_REACH, RW_OFF, RW_COPING, RW_PARAPET, RW_FLUSH = 3.0, 0.6, 0.15, 1.0, 0.12
        RW_RIDE_OK = [(-318.0, -858.0, -262.0, -785.0)]
        walls_ = json.loads(gzip_.decompress(open(wf_, 'rb').read()))['walls']
        H_rw = Hn.copy(); rw_n = 0
        walls_ = [w for w in walls_ if w['k'] != 'barrel']  # w12: through-barrels are render-only (no dig)
        # (w13) median of each riding vertex's riding 8-neighbours (>= 3 of them), for the remnant rule
        RW_BUMP = 0.5
        _rsrc = np.where(riding2 & ~lake_m, Hn, np.nan)
        _st = []
        for dj in (-1, 0, 1):
            for di in (-1, 0, 1):
                if dj or di:
                    sh_ = np.full((rows, cols), np.nan)
                    sh_[max(dj, 0):rows + min(dj, 0), max(di, 0):cols + min(di, 0)] = \
                        _rsrc[max(-dj, 0):rows + min(-dj, 0), max(-di, 0):cols + min(-di, 0)]
                    _st.append(sh_)
        _st = np.stack(_st)
        with np.errstate(all='ignore'):
            rnb_med = np.where(np.isfinite(_st).sum(0) >= 3, np.nanmedian(_st, axis=0), np.inf)
        del _st, _rsrc
        for w in walls_:
            if w['k'] == 'portal':
                # in front of a tunnel's headwall, its width + 0.5 m each side. (The tunnel behind it is not dug: the ground
                # shader leaves the ground out of it, src/world/terrain/ground-shader.js loadGroundHoles.)
                (ax, az, _, _), (bx, bz, _, _) = np.asarray(w['p'], float).reshape(-1, 4)[[0, -1]]
                L = np.hypot(bx - ax, bz - az); ux, uz = (bx - ax) / L, (bz - az) / L
                nx, nz = -uz, ux  # s = +1: towards the open road
                mx, mz = (ax + bx) / 2, (az + bz) / 2
                line_ = mouth_line(mx, mz, nx, nz) if isinstance(w.get('id'), int) else None
                if line_:
                    R_ = L / 2 + 5
                    j0, j1, i0, i1 = grid.window(mx - R_, mz - R_, mx + R_, mz + R_)
                    sl = (slice(j0, j1 + 1), slice(i0, i1 + 1))
                    jj, ii = np.mgrid[j0:j1 + 1, i0:i1 + 1]
                    cx, cz = grid.x0 + ii * grid.res - mx, grid.z0 + jj * grid.res - mz
                    lat, dep = cx * ux + cz * uz, -(cx * nx + cz * nz)
                    blk = Hn[sl]
                    # oldtown-w11-01: the vertex row just outside the face kept the hill's height (a 4 m ridge
                    # across the mouth, Tunnel de la Barre): the apron in front of the mouth is road level
                    # (w15: at every mouth, on the street's own slope)
                    lvl_ = w['y0'] + line_[1] * np.maximum(-dep, 0.0)
                    apr = (np.abs(lat) <= L / 2 + 0.5) & (dep > -2.9) & (dep < 0.3) & ~lake_m[sl] & (blk > lvl_ + 0.15)
                    new = np.where(apr, np.maximum(lvl_, lake + LAKE_PAD + 0.03), blk)
                    rw_n += int((np.abs(new - blk) > 0.05).sum()); Hn[sl] = new
                continue
            if w.get('nt'):  # guard parapets (stairwells): the ground there is the terrain agent's
                continue
            P = np.asarray(w['p'], float).reshape(-1, 4)
            for k in range(len(P) - 1):
                (ax, az, ayb, ayt), (bx, bz, byb, byt) = P[k], P[k + 1]
                dx, dz = bx - ax, bz - az; L = np.hypot(dx, dz)
                if L < 1e-6:
                    continue
                nx, nz = -dz / L * w['s'], dx / L * w['s']  # towards the low side
                j0, j1, i0, i1 = grid.window(min(ax, bx) - RW_REACH, min(az, bz) - RW_REACH,
                                             max(ax, bx) + RW_REACH, max(az, bz) + RW_REACH)
                if j1 < j0 or i1 < i0:
                    continue
                jj, ii = np.mgrid[j0:j1 + 1, i0:i1 + 1]
                cx, cz = grid.x0 + ii * grid.res, grid.z0 + jj * grid.res
                t = ((cx - ax) * dx + (cz - az) * dz) / (L * L)
                sd = (cx - ax) * nx + (cz - az) * nz
                ride_ok = np.zeros_like(t, bool)
                for (x0_, z0_, x1_, z1_) in RW_RIDE_OK:
                    ride_ok |= (cx >= x0_) & (cx <= x1_) & (cz >= z0_) & (cz <= z1_)
                sl = (slice(j0, j1 + 1), slice(i0, i1 + 1))
                free = ~frozen[sl] & ~lake_m[sl] & ~bld_m[sl] & (~riding2[sl] | ride_ok)
                inb = (t >= -0.05) & (t <= 1.05) & (np.abs(sd) <= RW_REACH) & free
                if not inb.any():
                    continue
                tc = np.clip(t, 0, 1)
                yt = ayt + tc * (byt - ayt); yb = ayb + tc * (byb - ayb)
                yhi = yt - (RW_PARAPET if w['k'] == 'drop' else -RW_FLUSH if w.get('u') else RW_COPING)
                ylo = np.maximum(yb + 0.4, lake + LAKE_PAD + 0.03)  # never moves the shoreline
                if ride_ok.any():  # the upper way's own level, not its dips
                    hs = H_rw[sl][(sd < -RW_OFF) & (sd > -RW_REACH - 1) & (t >= -0.5) & (t <= 1.5)]
                    if hs.size:
                        yhi = np.where(ride_ok, np.maximum(yhi, np.percentile(hs, 90)), yhi)
                if w.get('u'):    # (w19) its foot is the lowest ground under the deck: on a bank only that much is dug as the survey shows a metre before it
                    ylo = np.maximum(ylo, bare(cx + nx, cz + nz))
                blk = Hn[sl]
                tin = (t >= 0.0) & (t <= 1.0)
                hi = inb & (sd < -RW_OFF)
                if w.get('u'):    # an abutment: the street behind it may go down from the bridge; only a hollow is filled
                    hi &= Hn[sl] < yhi - 0.6
                # the low side never digs a riding cell (in RW_RIDE_OK boxes only the upper way is lifted);
                # within one grid diagonal in front of the face the ground always drops to the foot, further
                # out only where it is already below the top (terrace corners stay)
                lo = inb & ~riding2[sl] & (sd >= -RW_OFF) & ((H_rw[sl] < yhi - 0.3) | (tin & (sd <= 2.9)))
                # riding-band cells there too when they are a bank remnant > 0.5 m above the foot (the way
                # itself is at the foot; this only takes the bump off its edge). (w13) A remnant is a bump on
                # its own way: > RW_BUMP above the median of its riding neighbours, and it comes down to that
                # median at most (never to a foot below its way: that dug 1-3 m trenches across stairs and
                # paths running down to a wall's foot or along its top, Chemin du Calvaire, steps 61123307)
                rb = (tin & (sd >= 0) & (sd <= 2.9) & riding2[sl] & ~frozen[sl] & ~lake_m[sl] & ~deck_m[sl]
                      & (Hn[sl] > np.maximum(ylo, rnb_med[sl]) + RW_BUMP))
                ylo = np.where(rb, np.maximum(ylo, rnb_med[sl]), ylo)
                lo |= rb
                mid = ylo + 0.5 * (yhi - ylo)      # (w19) what is on its own level already stays as surveyed
                hi &= blk < mid
                lo &= blk > mid
                new = np.where(hi, np.maximum(blk, yhi), np.where(lo, np.minimum(blk, ylo), blk))
                rw_n += int((np.abs(new - blk) > 0.05).sum())
                Hn[sl] = new
        # w12 (oldtown-w11-02, Rue Curtat): past a wall's ends nothing covers the bank, so a low-side vertex
        # within a cell diagonal of an end that stands above the street level 4 m further out on the low
        # side (the ground the wall stood on) comes down to it
        rw_x = 0
        for w in walls_:
            if w['k'] == 'portal' or w.get('nt'):
                continue
            P = np.asarray(w['p'], float).reshape(-1, 4)
            if len(P) < 2:
                continue
            for (ex, ez, _, _), (qx, qz, _, _) in ((P[0], P[1]), (P[-1], P[-2])):
                ux, uz = ex - qx, ez - qz; L = np.hypot(ux, uz)  # outward along the wall at this end
                if L < 1e-6:
                    continue
                ux, uz = ux / L, uz / L
                # low side of the wall (w['s'] is relative to the point order)
                (sx, sz) = (P[1][0] - P[0][0], P[1][1] - P[0][1]) if (ex, ez) == (P[0][0], P[0][1]) else (P[-1][0] - P[-2][0], P[-1][1] - P[-2][1])
                sL = np.hypot(sx, sz) or 1.0
                nx, nz = -sz / sL * w['s'], sx / sL * w['s']
                j0, j1, i0, i1 = grid.window(ex - 3.5, ez - 3.5, ex + 3.5, ez + 3.5)
                if j1 < j0 or i1 < i0:
                    continue
                jj, ii = np.mgrid[j0:j1 + 1, i0:i1 + 1]
                cx, cz = grid.x0 + ii * grid.res, grid.z0 + jj * grid.res
                sl = (slice(j0, j1 + 1), slice(i0, i1 + 1))
                along = (cx - ex) * ux + (cz - ez) * uz
                sd = (cx - ex) * nx + (cz - ez) * nz
                cand = ((along > 0) & (np.hypot(cx - ex, cz - ez) < 2.9) & (sd >= 0)
                        & ~riding2[sl] & ~lake_m[sl] & ~deck_m[sl] & ~bld_m[sl] & ~frozen[sl])
                if not cand.any():
                    continue
                fx, fz = cx + nx * 4.0, cz + nz * 4.0
                fi = np.clip(np.rint((fx - grid.x0) / grid.res).astype(int), 0, Hn.shape[1] - 1)
                fj = np.clip(np.rint((fz - grid.z0) / grid.res).astype(int), 0, Hn.shape[0] - 1)
                tgt = np.maximum(Hn[fj, fi], lake + LAKE_PAD + 0.03)
                blk = Hn[sl]
                low = cand & (blk > tgt + 0.3) & (blk > lake + LAKE_PAD)
                if low.any():
                    Hn[sl] = np.where(low, tgt, blk)
                    rw_x += int(low.sum())
        rw_n += rw_x
        print(f'retaining walls: {len(walls_)} walls, {rw_n} cell moves ({rw_x} at wall ends)')

    snap('12-walls', Hn)
    made.stage(Hn, False)
    # --- 10b. open metro bed, again (Wave 10, slopes-w10-04): no wall bank over the M2 track
    if mb_core is not None:
        mb2 = mb_core & (Hn > mb_c + 0.05)
        print(f'metro bed (after walls): {int(mb2.sum())} cells lowered back')
        Hn = np.where(mb2, mb_c, Hn)

    # --- 13. open stairwells (Wave 10, flon-w10-01): the DTM rounds a stairwell (Voie du Chariot: a spiral
    # stair round a lift, ways 1380921254 / 1380921256, down to the Flon level) into a 10 m grass crater.
    # Make it a shaft: inside SW_R a flat floor at the landing level (the pit's low percentile), from
    # SW_R to SW_R + SW_RIM the level of the nearest plaza cell beyond, so the side is one cell. Buildings are untouched; the stair's riding cells inside are part of the shaft.
    # (w11: the whole DTM pit; no raised rim, it pushed spikes through the walls agent's rim wall)
    STAIRWELLS = [(-390.0, -771.0, 5.2)]   # centre x, z, shaft radius (m)
    SW_RIM = 0.0
    for (sx, sz, sr) in STAIRWELLS:
        R_ = sr + SW_RIM + 3.0
        j0, j1, i0, i1 = grid.window(sx - R_, sz - R_, sx + R_, sz + R_)
        sl = (slice(j0, j1 + 1), slice(i0, i1 + 1))
        jj, ii = np.mgrid[j0:j1 + 1, i0:i1 + 1]
        rr = np.hypot(grid.x0 + ii * grid.res - sx, grid.z0 + jj * grid.res - sz)
        blk = Hn[sl]; free = ~bld_m[sl] & ~lake_m[sl]
        inner = free & (rr <= sr)
        rim = free & (rr > sr) & (rr <= sr + SW_RIM)
        outer = free & (rr > sr + SW_RIM)
        if not (inner.any() and outer.any()):
            continue
        floor_ = float(np.percentile(blk[inner], 10)); plaza = float(np.median(blk[outer]))
        # the rim follows the plaza beside it (its own slope), not one level
        _, (oj, oi) = ndimage.distance_transform_edt(~outer, return_indices=True)
        new = np.where(inner, floor_, np.where(rim, np.maximum(blk, blk[oj, oi]), blk))
        # (walls agent, round 3) shoreline guard: lake-level cells stay, nothing sinks to lake + LAKE_PAD
        new = np.where(blk <= lake + LAKE_PAD, blk, np.maximum(new, lake + LAKE_PAD + 0.03))
        print(f'stairwell ({sx:.0f}, {sz:.0f}): floor {floor_:.2f}, plaza {plaza:.2f}, '
              f'{int((np.abs(new - blk) > 0.05).sum())} cells')
        Hn[sl] = new

    snap('13-stairwell', Hn)
    made.stage(Hn)
    # (w15) A roof park's whole outline is building here, not only its collider strip along the facade: the slope
    # the survey shows under the car park came out through the facade as a row of lumps (Avenue Mon-Repos).
    park_m = np.zeros_like(bld_m)
    if os.path.exists(ROOF_PARKS_F):
        with open(ROOF_PARKS_F) as f:
            rp_ = json.load(f)
        XX, ZZ = np.meshgrid(grid.x0 + grid.res * np.arange(cols), grid.z0 + grid.res * np.arange(rows))
        for key in ROOF_PARKS:
            for r_ in rp_.get(key, {}).get('outline', []):
                pg = Polygon(r_).buffer(0) if len(r_) >= 3 else Polygon()
                if pg.area > 100:
                    park_m |= shapely.contains_xy(pg, XX, ZZ)
    bld_s = bld_m | park_m
    # --- 14. facade aprons (Wave 10, slopes-w10-07, stfrancois-w10-08): between a street and a facade the
    # DTM can bank up against the wall (the building interpolated into the bare earth), burying doors and
    # windows. Free ground within AP_WALL cells of a footprint and AP_WAY cells of a way's riding cells
    # drops to the nearest riding level + AP_KERB + AP_GRADE per metre from it, where it stands more than
    # AP_MOUND above that (up to AP_MAX: more is a real terrace). Only lowers.
    AP_WALL, AP_WAY, AP_KERB, AP_GRADE, AP_MOUND, AP_MAX = 2, 5, 0.15, 0.12, 0.8, 3.5
    d_b = ndimage.distance_transform_edt(~bld_s)
    d_r, (rj, ri) = ndimage.distance_transform_edt(~riding2, return_indices=True)
    ap = (~bld_s & ~riding2 & ~lake_m & ~frozen & ~open_ & (d_b <= AP_WALL) & (d_r <= AP_WAY))
    if mb_core is not None:
        ap &= ~mb_core
    tgt_ap = np.maximum(Hn[rj, ri] + AP_KERB + AP_GRADE * d_r * grid.res, lake + LAKE_PAD + 0.03)  # shoreline stays
    # (walls agent, round 3) shoreline guard: lake-level cells stay, nothing sinks to lake + LAKE_PAD
    ap &= Hn > lake + LAKE_PAD
    tgt_ap = np.maximum(tgt_ap, lake + LAKE_PAD + 0.03)
    ap &= (Hn - tgt_ap > AP_MOUND) & (Hn - tgt_ap <= AP_MAX)
    print(f'facade aprons: {int(ap.sum())} cells lowered, mean {float((Hn - tgt_ap)[ap].mean()) if ap.any() else 0:.2f} m')
    Hn = np.where(ap, tgt_ap, Hn)

    snap('14-aprons', Hn)
    made.stage(Hn, False)
    # --- 15. facade seal (Wave 11, gare-w11-05 / oldtown-w11-02 / flon-w11-06 / slopes-w11-10): a
    # triangle with one corner inside a footprint and one outside slopes out through the wall when the
    # inside corner stands higher (pyramids and mounds against ground floors). Every vertex inside a
    # footprint with an outside 8-neighbour (it shares a triangle with the street) drops to the lowest
    # of those outside neighbours: the building hides it, and its triangles then only fall towards the
    # wall. Never below the buried wall foot (wall_floor), the lake pad, or for passages (riding cells).
    # Measured by pipeline/terrain/facade_check.py.
    out_h = np.where(bld_s, np.inf, Hn)
    nb_min = ndimage.minimum_filter(out_h, size=3, mode='nearest')
    fs_tgt = np.maximum(nb_min, np.where(np.isfinite(wall_floor), wall_floor, -np.inf))
    fs_tgt = np.maximum(fs_tgt, lake + LAKE_PAD + 0.03)
    # (w12) a way's riding corner that reaches one vertex into a footprint is under the wall (the building
    # collider keeps riders out); only real passages (riding cells deeper inside) keep their level
    din_f = ndimage.distance_transform_edt(bld_s)
    passage = ndimage.binary_dilation(riding2 & bld_s & (din_f >= 2), structure=np.ones((3, 3), bool), iterations=2)
    seal_ok = ~riding2 | ~passage | park_m
    # ...but a corner the way's centreline crosses carries the rider: such corners drop FS_RIDE_DROP at most (0.3 broke the 0.3 m step test)
    FS_RIDE_DROP = 0.15
    fs_tgt = np.where(riding2 & ~park_m, np.maximum(fs_tgt, Hn - FS_RIDE_DROP), fs_tgt)
    fs = bld_s & np.isfinite(nb_min) & seal_ok & ~lake_m & (Hn > fs_tgt + 0.01)
    if os.environ.get('CC_NO_SEAL'):
        fs[:] = False
    print(f'facade seal: {int(fs.sum())} inner-ring vertices lowered, mean {float((Hn - fs_tgt)[fs].mean()) if fs.any() else 0:.2f} m, '
          f'{int((bld_s & np.isfinite(nb_min) & (Hn > nb_min + 0.01) & ~fs & seal_ok & ~lake_m).sum())} held by the wall foot')
    Hn = np.where(fs, fs_tgt, Hn)

    # 15b. the outer ring: the DTM's building bump also spills a metre or two past the footprint, so the
    # free vertices right outside a wall (not riding, lake, deck) drop to the street-side ground: the mean
    # of the free vertices 2-3 cells out in a 7x7 window, extrapolated towards the wall where the ground
    # falls away from it (the ring 4-5 cells out). Only lowers, by up to FS_MAX (more is a real terrace).
    FS_MAX = 3.0
    # (w12: two rings, 2.3 / 2.9-4.3 / 6.3, measured worse: 9.8 % against 8.0 %)
    FS_RING, FS_REF0, FS_REF1, FS_EXT1 = 1.5, 2.0, 3.2, 5.2
    d_b2 = ndimage.distance_transform_edt(~bld_s)
    free_o = ~bld_s & ~riding2 & ~lake_m & ~frozen
    r1 = free_o & (d_b2 <= FS_RING) & ~open_
    r1 &= ~laser25.inside(*np.meshgrid(grid.x0 + grid.res * np.arange(cols), grid.z0 + grid.res * np.arange(rows)), 2.0)   # (w19) the ground points of 2025 have no bump of a house

    def ring_mean(mask):
        w = mask.astype(float)
        s_ = ndimage.uniform_filter(np.where(mask, Hn, 0.0), size=7, mode='nearest')
        c_ = ndimage.uniform_filter(w, size=7, mode='nearest')
        return np.where(c_ > 1e-6, s_ / np.maximum(c_, 1e-6), np.nan)
    ref23 = ring_mean(~bld_s & ~lake_m & (d_b2 >= FS_REF0) & (d_b2 <= FS_REF1))
    ref45 = ring_mean(~bld_s & ~lake_m & (d_b2 > FS_REF1) & (d_b2 <= FS_EXT1))
    grade = np.where(np.isfinite(ref45), np.maximum(ref23 - ref45, 0.0), 0.0)
    tgt_o = ref23 + 0.75 * grade + 0.05
    # (w12, flon-w12-06) a thin building between two levels (a shop strip with the upper road behind it)
    # lifts the ring mean: the vertex also never stands more than FS_NB above its lowest outside neighbour
    FS_NB = 0.3
    # (only beside a way: its riding neighbours are the pavement; a terrace edge keeps its level)
    nb_out = ndimage.minimum_filter(np.where(riding2 & ~bld_s & ~lake_m, Hn, np.inf), size=3, mode='nearest')
    tgt_o = np.where(np.isfinite(nb_out), np.where(np.isfinite(tgt_o), np.minimum(tgt_o, nb_out + FS_NB), nb_out + FS_NB), tgt_o)
    tgt_o = np.maximum(tgt_o, lake + LAKE_PAD + 0.03)
    ob = r1 & np.isfinite(tgt_o) & (Hn > tgt_o + 0.1) & (Hn - tgt_o <= FS_MAX)
    if os.environ.get('CC_NO_SEAL'):
        ob[:] = False
    print(f'facade seal (outer ring): {int(ob.sum())} vertices lowered, mean {float((Hn - tgt_o)[ob].mean()) if ob.any() else 0:.2f} m')
    Hn = np.where(ob, tgt_o, Hn)
    # the inner ring again (its outside neighbours just came down)
    out_h = np.where(bld_s, np.inf, Hn)
    nb_min = ndimage.minimum_filter(out_h, size=3, mode='nearest')
    fs_tgt = np.maximum(np.maximum(nb_min, np.where(np.isfinite(wall_floor), wall_floor, -np.inf)), lake + LAKE_PAD + 0.03)
    fs_tgt = np.where(riding2 & ~park_m, np.maximum(fs_tgt, Hn - FS_RIDE_DROP), fs_tgt)
    fs = bld_s & np.isfinite(nb_min) & seal_ok & ~lake_m & (Hn > fs_tgt + 0.01) & (not os.environ.get('CC_NO_SEAL'))
    Hn = np.where(fs, fs_tgt, Hn)

    snap('15-seal', Hn)
    made.stage(Hn, False)
    # --- 16. roof parks (Wave 11, stfrancois-w11-01): see roof_park_lifts; the ground rises to the roof
    # there (only lifts; the pool hall on top hides the rest)
    for key, pj, pi, ry, _ in rp_lifts:
        up = (ry > Hn[pj, pi]) & ~lake_m[pj, pi]
        print(f'roof park {key}: {int(up.sum())} vertices lifted, mean {float((ry - Hn[pj, pi])[up].mean()) if up.any() else 0:.2f} m')
        Hn[pj[up], pi[up]] = ry[up]

    snap('16-roofpark', Hn)
    made.stage(Hn)
    # --- 17. riding spikes (w12, oldtown-w12-03 Curtat): a lone riding vertex left at the DTM level
    # where a way runs along the foot of a retaining wall (wall end, near_wall cells keep their level)
    # stood up to 3 m above every riding neighbour. It takes the median of its riding neighbours.
    RS_MAX = 0.5
    # (w13, footway 45779956 under the DTM's 484 m plateau) two adjacent riding vertices left at another
    # level each see the other as a neighbour: a vertex more than RS_PAIR above its second-highest riding
    # neighbour (>= 4 of them) is one too. Two passes (the pair's second vertex follows the first).
    RS_PAIR = 1.0
    rs_src = riding2 & ~bld_m & ~lake_m & ~deck_m & ~anchors
    rs_tot = 0; rs_drop = []
    # (w19) a neighbour on the other side of a wall says nothing: a path along the top of a wall came down to the street at its foot, up to 6.5 m
    from refit import crossed, walls_in
    walled = crossed((rows, cols), walls_in(meta))[1] if os.path.exists(wf_) else {}
    for _pass in range(2):
        nb_stack = []
        src = np.where(rs_src, Hn, np.nan)
        for dj in (-1, 0, 1):
            for di in (-1, 0, 1):
                if dj == 0 and di == 0:
                    continue
                sh = np.full((rows, cols), np.nan)
                sh[max(dj, 0):rows + min(dj, 0), max(di, 0):cols + min(di, 0)] = \
                    src[max(-dj, 0):rows + min(-dj, 0), max(-di, 0):cols + min(-di, 0)]
                e = walled.get((-dj, -di))                # the edge to that neighbour, kept with the first of its two ends
                if e is not None:
                    sh[e] = np.nan
                elif (dj, di) in walled:
                    e = walled[(dj, di)]
                    sh[max(dj, 0):rows + min(dj, 0), max(di, 0):cols + min(di, 0)][e[max(-dj, 0):rows + min(-dj, 0), max(-di, 0):cols + min(-di, 0)]] = np.nan
                nb_stack.append(sh)
        nb_stack = np.stack(nb_stack)
        with np.errstate(all='ignore'):
            nb_cnt = np.isfinite(nb_stack).sum(0)
            srt = np.sort(np.where(np.isfinite(nb_stack), nb_stack, -np.inf), axis=0)   # ascending, -inf first
            nb_max = srt[-1]; nb_2nd = srt[-2]
            nb_med = np.nanmedian(np.where(nb_cnt > 0, nb_stack, 0.0), axis=0)
        del nb_stack, srt
        rs = rs_src & (nb_cnt >= 3) & (Hn > nb_max + RS_MAX)
        rs |= rs_src & (nb_cnt >= 4) & (Hn > nb_2nd + RS_PAIR)
        rs &= not os.environ.get('CC_NO_RS')
        if rs.any():
            rs_drop.append(float((Hn - nb_med)[rs].mean()))
        rs_tot += int(rs.sum())
        Hn = np.where(rs, nb_med, Hn)
    print(f'riding spikes: {rs_tot} vertices lowered, mean {np.mean(rs_drop) if rs_drop else 0:.2f} m')

    # --- 17b. lone points (w15): one vertex, or a pair, more than LP_MIN above the third-highest (below the
    # third-lowest) of its eight neighbours is no ground but a pyramid or a hole 4 m across: a shaft, a kiosk or a hedge
    # left in the survey. It takes that neighbour's level. Not on ways (17), in buildings, in the lake or under decks,
    # and not within LP_WALL of a wall, where each side has its own level (src/world/walls/cut.js).
    LP_MIN, LP_WALL = 0.9, 3.0
    lp_free = ~bld_s & ~riding2 & ~lake_m & ~deck_m & ~anchors & ~frozen
    lp_free[[0, -1], :] = False; lp_free[:, [0, -1]] = False
    lp_free &= ~ndimage.binary_dilation(lake_m, np.ones((3, 3)))  # the tip of a jetty is no spike: the shoreline stays
    lp_tree = None
    if os.path.exists(wf_):
        lp_lines = [LineString(np.asarray(w['p'], float).reshape(-1, 4)[:, :2]) for w in walls_ if len(w['p']) >= 8]
        lp_tree = shapely.STRtree(lp_lines) if lp_lines else None
    lp_n = [0, 0]
    for _pass in range(2):
        nb = np.sort(np.stack([np.roll(np.roll(Hn, dj, 0), di, 1) for dj in (-1, 0, 1) for di in (-1, 0, 1) if dj or di]), 0)
        for sgn, ref in ((0, nb[-3]), (1, nb[2])):
            jj, ii = np.nonzero(lp_free & ((Hn > ref + LP_MIN) if sgn == 0 else (Hn < ref - LP_MIN)))
            if len(jj) and lp_tree is not None:
                d_ = lp_tree.query_nearest(shapely.points(grid.x0 + ii * grid.res, grid.z0 + jj * grid.res),
                                           return_distance=True, all_matches=False)[1]
                jj, ii = jj[d_ > LP_WALL], ii[d_ > LP_WALL]
            Hn[jj, ii] = ref[jj, ii]
            lp_n[sgn] += len(jj)
    print(f'lone points: {lp_n[0]} spikes lowered, {lp_n[1]} holes filled')

    snap('17-spikes', Hn)
    made.stage(Hn, False)
    # --- 18. pit fills (w12, flon-w12-04): slots the DTM keeps where a structure was removed (the LEB
    # station opening and the sunken bowl around it on Place de l'Europe: 7 m deep slot in a 3 m bowl, 20 x 28 m, unguarded, nothing in the game fills it). Inside the
    # box, vertices below `below` are refilled by a Laplace fill from the rim (a smooth ramp between the
    # plaza and the lower ground). (x0, x1, z0, z1, below)
    # w14 (flon-w13-03): the north end of the same slot, beside the red lift tower of the Interface Flon
    PIT_FILLS = [(-297.0, -277.0, -764.0, -734.0, 479.0), (-300.0, -279.0, -737.0, -707.0, 479.3)]
    for x0_, x1_, z0_, z1_, below in PIT_FILLS:
        js_, is_ = grid.nearest(np.array([x0_, x1_]), np.array([z0_, z1_]))
        j0_, j1_ = sorted(int(v) for v in js_); i0_, i1_ = sorted(int(v) for v in is_)
        sub = Hn[j0_ - 1:j1_ + 2, i0_ - 1:i1_ + 2].copy()
        pit = np.zeros(sub.shape, bool)
        pit[1:-1, 1:-1] = sub[1:-1, 1:-1] < below
        pit &= ~(bld_m | lake_m | riding2 | deck_m)[j0_ - 1:j1_ + 2, i0_ - 1:i1_ + 2]
        if not pit.any():
            continue
        f_ = np.where(pit, np.nan, sub)
        f_[pit] = np.nanmean(np.where(pit, np.nan, sub))
        for _ in range(400):
            p_ = np.pad(f_, 1, mode='edge')
            avg = (p_[:-2, 1:-1] + p_[2:, 1:-1] + p_[1:-1, :-2] + p_[1:-1, 2:]) * 0.25
            f_[pit] = avg[pit]
        print(f'pit fill ({x0_:.0f}, {z0_:.0f}): {int(pit.sum())} vertices raised, mean {float((f_ - sub)[pit].mean()):.2f} m')
        Hn[j0_ - 1:j1_ + 2, i0_ - 1:i1_ + 2] = f_

    # --- 18a. station slab (w14, slopes-w13-02): the roof of the m2 station Délices, 412.5-413.2 m in the DTM, about
    # 2 m over the footpaths along both sides (its doors open onto them). The corridor and wall stages wore it down
    # and the old metro bed left a pit in it; inside the slab (centre, axis a -> b, half width) the DTM comes back.
    SLABS = [((-451.6, 187.6), (-461.0, 231.0), 4.9)]
    for (ax, az), (bx, bz), hw_ in SLABS:
        j0, j1, i0, i1 = grid.window(min(ax, bx) - hw_, min(az, bz) - hw_, max(ax, bx) + hw_, max(az, bz) + hw_)
        jj, ii = np.mgrid[j0:j1 + 1, i0:i1 + 1]
        dx, dz = bx - ax, bz - az; L_ = np.hypot(dx, dz)
        cx, cz = grid.x0 + ii * grid.res - ax, grid.z0 + jj * grid.res - az
        u_, v_ = (cx * dx + cz * dz) / L_, (cx * dz - cz * dx) / L_
        in_ = (u_ >= 0) & (u_ <= L_) & (np.abs(v_) <= hw_)
        sl = np.s_[j0:j1 + 1, i0:i1 + 1]
        print(f'station slab ({ax:.0f}, {az:.0f}): {int((in_ & (H0[sl] > Hn[sl] + 0.05)).sum())} vertices raised')
        Hn[sl] = np.where(in_, np.maximum(Hn[sl], H0[sl]), Hn[sl])

    # --- 18b. quay shore (w13, ouchy-w13-01): the land under every quay's coping slab at the promenade
    # level (surface_polish.quay_shore), so src/world/water/quays.js can lay the coping flush with it
    if quay_seg is not None and sdw is not None and sdw.shape == (rows, cols):
        Hq_, qs_m = polish.quay_shore(grid, Hn, quay_seg, sdw, bld_m | deck_m | anchors, lake, protect=quay_protect)
        print(f'quay shore: {int(qs_m.sum())} vertices levelled, {int((qs_m & (Hq_ > Hn)).sum())} raised, '
              f'mean |change| {float(np.abs(Hq_ - Hn)[qs_m].mean()) if qs_m.any() else 0:.2f} m')
        Hn = Hq_
    snap('18-pits', Hn)
    made.stage(Hn)
    def pin_field(pins):
        pw = np.zeros((rows, cols))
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
            pw[sl] = np.maximum(pw[sl], w)
        return pw
    with open(os.path.join(ROOT, 'public', 'data', 'docks', 'docks.json')) as f:
        docks = json.load(f)['docks']
    # dock racks sit at the baked dock y: keep the original ground under them
    pins = [(d['x'], d['z']) for d in docks]
    # landmarks: a point height only; pinned to the original only if the surface moved > 0.6 m there,
    # otherwise the triangle under it is nudged (exact_points below)
    gtmp = Grid(meta, Hn)
    # landmarks on carved ground are neither pinned to the old DTM nor nudged (a nudge raises a mound
    # under the arch): their y is re-baked from this heightfield (pipeline/landmarks/build.py)
    lm_carved = [l['id'] for l in landmarks if carved_near[grid.nearest(l['x'], l['z'])]
                 and abs(float(Grid(meta, Hn).height(l['x'], l['z'])) - l['y']) > 0.05]
    if lm_carved:
        print('landmarks on carved ground (re-bake their y: pipeline/landmarks/build.py):', lm_carved)
    pins += [(l['x'], l['z']) for l in landmarks if l['id'] not in ramp_lm
             and not carved_near[grid.nearest(l['x'], l['z'])] and abs(float(gtmp.height(l['x'], l['z'])) - l['y']) > 0.6]
    Hn = Hn + pin_field(pins) * (H0 - Hn)
    # spawn + start line: only where the conditioned ground would start the rider uphill
    gtmp = Grid(meta, Hn)
    sp_pins = []
    for d in docks:
        sp_ = d.get('spawn')
        if not sp_:
            continue
        dx, dz = np.sin(sp_['heading']), -np.cos(sp_['heading'])
        rise = float(gtmp.height(sp_['x'] + dx * 20, sp_['z'] + dz * 20) - gtmp.height(sp_['x'], sp_['z']))
        if rise > 0.2:
            sp_pins += [(sp_['x'], sp_['z'])] + [(sp_['x'] + dx * t, sp_['z'] + dz * t) for t in (10.0, 20.0)]
    if sp_pins:
        Hn = Hn + pin_field(sp_pins) * (H0 - Hn)
    print(f'pins: {len(pins)} dock/landmark, {len(sp_pins) // 3} uphill spawns pinned')
    on_c = [bool(carved_near[grid.nearest(l['x'], l['z'])]) for l in landmarks]
    bad = polish.exact_points(grid, Hn, [(l['x'], l['z'], l['y']) for l, c in zip(landmarks, on_c) if not c])
    bad += polish.exact_points(grid, Hn, [(l['x'], l['z'], l['y']) for l, c in zip(landmarks, on_c)
                                          if c and l['id'] not in lm_carved], max_fix=1.0)
    if bad:
        print('WARNING: landmark heights off by more than 0.6 m:', bad)

    snap('19-pins', Hn)
    made.stage(Hn)
    # --- 20. last look (w15): single points that no other step may keep. (a) A vertex hidden in a building shares its
    # triangles with the ground outside. Where it stands more than SP_IN above all its outside neighbours it belongs to
    # the street on the other side of the building, and its triangles come out through the facade as spikes (up to 14 m
    # beside the metro entrance in the Flon: stage 15 keeps the corners of a footway along the wall). It takes their
    # level, and is raised to it where it lies as far below. (b) A vertex more than SP_LONE above (below) all eight
    # neighbours is no ground anywhere, also beside a wall: a terrace has at least two. (c) Within SP_WALL cells of a
    # building a vertex more than SP_SIDE above the third-highest of its neighbours outside, with at most one of them at
    # its own level, is the building's bump in the survey, also where a way or a wall kept it (Rue Centrale 1): it
    # takes the level of that neighbour.
    SP_IN, SP_LONE, SP_WALL, SP_SIDE = 0.8, 1.5, 1.5, 1.2
    k4 = np.array([[1, 2, 1], [2, 0, 2], [1, 2, 1]], float)
    ring8 = np.ones((3, 3), bool); ring8[1, 1] = False
    sp_free = ~ndimage.binary_dilation(lake_m, np.ones((3, 3)))
    sp_n = np.zeros(5, int)
    sp_side = sp_free & ~bld_s & (ndimage.distance_transform_edt(~bld_s) <= SP_WALL)
    for _pass in range(3):
        nb = np.stack([np.roll(np.roll(np.where(bld_s, -np.inf, Hn), dj, 0), di, 1) for dj in (-1, 0, 1) for di in (-1, 0, 1) if dj or di])
        same = (np.abs(nb - Hn) < 1.0).sum(0)
        few = np.isfinite(nb).sum(0) >= 4
        third = np.sort(nb, 0)[-3]
        side = sp_side & few & (same <= 1) & (Hn > np.where(few, third, np.inf) + SP_SIDE)
        side[[0, -1], :] = False; side[:, [0, -1]] = False
        Hn = np.where(side, third, Hn)
        out_ = (~bld_s).astype(float)
        hi = ndimage.maximum_filter(np.where(bld_s, -np.inf, Hn), size=3, mode='nearest')
        lo = ndimage.minimum_filter(np.where(bld_s, np.inf, Hn), size=3, mode='nearest')
        w_ = ndimage.correlate(out_, k4, mode='nearest')
        lv = np.where(w_ > 0, ndimage.correlate(np.where(bld_s, 0.0, Hn), k4, mode='nearest') / np.maximum(w_, 1e-6), Hn)
        lv = np.maximum(lv, np.where(np.isfinite(wall_floor), wall_floor, -np.inf))
        up = bld_s & sp_free & (w_ > 0) & (Hn > hi + SP_IN) & (lv < Hn)
        dn = bld_s & sp_free & (w_ > 0) & (Hn < lo - SP_IN)
        Hn = np.where(up | dn, lv, Hn)
        M8 = ndimage.maximum_filter(Hn, footprint=ring8, mode='nearest')
        m8 = ndimage.minimum_filter(Hn, footprint=ring8, mode='nearest')
        top, pit = sp_free & (Hn > M8 + SP_LONE), sp_free & (Hn < m8 - SP_LONE)
        Hn = np.where(top, M8, np.where(pit, m8, Hn))
        sp_n += [int(up.sum()), int(dn.sum()), int(top.sum()), int(pit.sum()), int(side.sum())]
    print(f'last look: in buildings {sp_n[0]} lowered, {sp_n[1]} raised; lone points {sp_n[2]} lowered, {sp_n[3]} raised; beside buildings {sp_n[4]} lowered')
    snap('20-last', Hn)
    # --- 20b. the free ground back on the half-metre survey, without the kinks the stages above left (w19): see refit.py
    import refit
    # (a square is free ground, too, where no way crosses it: the plane fitted to it above cut the raised end of the Esplanade du Château down by 0.65 m,
    # and 1600 m2 of squares lay more than 0.25 m off the survey: report 55)
    set_ = laid | made.mask | park_m | (bld_m & ~bld_edge) | frozen | anchors | ramp_band | quay_m
    set_ |= ndimage.binary_dilation(lake_m | deck_m, np.ones((3, 3)))
    gx_, gz_ = np.meshgrid(meta['x0'] + meta['res'] * np.arange(meta['cols']), meta['z0'] + meta['res'] * np.arange(meta['rows']))
    # the bank under the great stair of the Palais de Rumine: its walkers climb onto the treads from there (test/hero-palud.test.js)
    set_ |= shapely.contains_xy(Polygon([(-24.7, -1062.9), (-36.5, -1037.0), (-44.2, -1040.5), (-32.4, -1066.4)]), gx_, gz_)
    for mx, mz, ux_, uz_, half_ in portals():          # the apron before a tunnel's mouth, where the street lies on its ramp
        t_, l_ = (gx_ - mx) * ux_ + (gz_ - mz) * uz_, np.abs((gz_ - mz) * ux_ - (gx_ - mx) * uz_)
        set_ |= (t_ > -1.0) & (t_ < 9.0) & (l_ < half_ + 2.0)
    share, across = refit.rests(meta, ways)
    across &= riding2 & ~set_          # (w19) held at the level of a way that lies beyond a wall: free ground
    share = np.where(riding2 & ~set_ & ~across, share, np.nan)
    if SNAP_DIR:
        np.savez(os.path.join(SNAP_DIR, 'refit-in.npz'), H=Hn, free=~set_ & (~riding2 | across), share=share, house=bld_s, floor=lake + LAKE_PAD + 0.03,
                 why=sum(np.asarray(m, bool).astype(np.uint16) << k for k, m in enumerate((laid, made.mask, park_m, bld_m & ~bld_edge, frozen, anchors, ramp_band, quay_m, area_m, riding2, lake_m | deck_m, bld_edge))))
    Hn = refit.refit(Hn, meta, ~set_ & (~riding2 | across), bld_s, lake + LAKE_PAD + 0.03, share, [pg for pg, _ in fps])
    snap('20b-refit', Hn)
    # --- 21. the last metres before each bridge (w17): the profiles above read them off the ground under the deck too
    joints.settle(Hn, H0, meta, bld_s | lake_m | (pin_field(pins) > 0.5))
    snap('21-joints', Hn)
    # --- 22. the last small steps on the ways (w18): see ease.py
    import ease
    lm_pts = [(l['x'], l['z']) for l in landmarks]
    held = bld_s | ndimage.binary_dilation(lake_m | deck_m, np.ones((3, 3)), iterations=2) | (pin_field(pins + lm_pts) > 0.01)
    if SNAP_DIR:
        np.savez_compressed(os.path.join(SNAP_DIR, 'ease-in.npz'), H=Hn, H0=H0, held=held)
    Hn = ease.ease(Hn, meta, held, H0)
    snap('22-eased', Hn)
    # --- 23. in front of an open tunnel the street lies on the ramp it is drawn on (roads/build.js mouthField), also beside its middle (w18)
    gx_, gz_ = np.meshgrid(grid.x0 + grid.res * np.arange(cols), grid.z0 + grid.res * np.arange(rows))
    for mx, mz, ux_, uz_, half_, y0_, _ in mouths_:
        out_, lat_ = (gx_ - mx) * ux_ + (gz_ - mz) * uz_, np.abs((gx_ - mx) * uz_ - (gz_ - mz) * ux_)
        ramp = y0_ + (float(Grid(meta, Hn).height(mx + 6 * ux_, mz + 6 * uz_)) - y0_) * np.clip(out_ / 6, 0, 1)
        on_ = (out_ > 0) & (out_ < 6) & (lat_ < half_ + 0.7) & (np.abs(Hn - ramp) < 0.6)
        Hn = np.where(on_, np.clip(Hn, ramp - 0.1, ramp + 0.1), Hn)
    # --- 24. level ground under what stands lower than the path beside it (w19, Sentier des Colombes): stairs and platform are decks of their own
    with open(os.path.join(ROOT, 'pipeline', 'heroes', 'colombes.json')) as f:
        sunk = json.load(f)
    Hn[shapely.contains_xy(Polygon(sunk['sunk']), gx_, gz_)] = sunk['foot']
    # --- 25. level places a way beside them took down with it (w19); above `lo` they get the level of the survey back: the south corner of the
    # cathedral's terrace (the ramp under the Escaliers du Marché, 2 m) and the Voie du Chariot at the head of its stairs (0.7 m)
    for x0_, z0_, x1_, z1_, lo_ in ((39, -931, 53, -925, 525.3), (-409, -775, -399, -757, 478.9),
                                    (19, -875, 19, -871, 504.7)):        # (the path under the terrace of the Rue Viret climbs to its wall, 0.6 m)
        x_, z_ = (v.ravel() for v in np.meshgrid(np.arange(x0_, x1_ + 1, 2.), np.arange(z0_, z1_ + 1, 2.)))
        for px, pz, py in zip(x_, z_, bare(x_, z_)):
            if py > lo_:
                Hn[int(round((pz - grid.z0) / grid.res)), int(round((px - grid.x0) / grid.res))] = py
    # --- 26. no ground through the roof of a low wing (w19): see under_roofs.py
    import under_roofs
    # (the vertices round a way keep its level too, but not under a roof the laser saw there: behind the wall of the Avenue Jean-Jacques-Mercier they
    # came up through the shops, report 77)
    rim_ = ndimage.binary_dilation(riding2 | deck_m, np.ones((3, 3)))
    rim_ &= riding2 | deck_m | ~under_roofs.seen(meta, Hn, riding2 | deck_m)
    Hn = under_roofs.under_roofs(Hn, meta, fps, bld_m, rim_ | park_m | by_deck | (pin_field(pins + lm_pts) > 0.01))
    # --- 27. no trough along the parapet of a terrace, no heap at the foot of a wall (w19): see terraces.py
    import terraces
    snap('26-roofs', Hn)
    Hn = terraces.level(Hn, meta, bld_s | lake_m | deck_m | frozen | quay_m | (pin_field(pins + lm_pts) > 0.01), bld_s | lake_m, ways=riding2, survey=H0)
    snap('27-terraces', Hn)
    if DRY:
        print(f'dry run: nothing written ({time.time() - t0:.1f}s)')
        return 0
    # --- write
    H_own = Hn.copy()
    # --- last: level ground round the underpass stairs (w15; also runs on its own)
    from level_wells import level_wells
    Hn, _ = level_wells(Hn, meta)
    # --- and beside stairs each side on its own level (w19)
    sys.path.insert(0, os.path.join(ROOT, 'pipeline', 'stairs'))
    from ground import beside_stairs
    Hn = beside_stairs(Hn, meta)
    print(f'{laser25.keep(Hn, meta)} vertices back on the ground of 2025')
    # --- and what stands beside a path on another level than the laser has there (w19); after the pits: a measured corner is none
    import path_levels
    import tops
    Hn = path_levels.lay(tops.fill_pits(Hn, meta), meta)
    # --- and single corners beside walls that some step before left on the wrong level: a dent or a heap (w20)
    import beside_walls
    Hn = beside_walls.lay(Hn, meta)
    # --- and under the forecourts that a model draws (w19); after the paths: the laser sees the model's steps, not what lies under them
    import forecourts
    Hn = forecourts.lay(Hn, meta)
    # --- and in front of every house (w19): the free ground as surveyed, a hidden step of the ground right behind the front where it needs one
    import fronts
    held_ = laid | frozen | quay_m | ramp_band | park_m | ndimage.binary_dilation(lake_m | deck_m, np.ones((3, 3))) | (pin_field(pins + lm_pts) > 0.01) | (np.abs(Hn - H_own) > 0.02) | path_levels.measured(meta, Hn.shape) | beside_walls.measured(meta, Hn.shape)     # (also those that stood right before)
    if SNAP_DIR:
        np.savez_compressed(os.path.join(SNAP_DIR, 'fronts-in.npz'), H=Hn, held=held_, ways=riding2, area=area_m, made=made.mask, edge=bld_edge, bld=bld_m)
    Hn = fronts.lay(Hn, meta, held_, riding2 & ~(np.nan_to_num(share, nan=1.0) < 0.5), fps)      # (corners that carry less than half of a way may move)
    Hn = path_levels.under(Hn, meta)
    # --- and the islands of the roundabouts: level with the street behind their kerb (w20)
    import roundabout_ground
    Hn = roundabout_ground.lay(Hn, meta)
    # --- and one even bed for the tram: the laser of 2025 saw its building site (w20)
    import tram_bed
    Hn = tram_bed.lay(Hn, meta)
    # --- and no heap of ballast or crossing of planks higher than the bed of the railway it lies in (w30)
    import rail_beds
    Hn = rail_beds.lay(Hn, meta)
    q = np.clip(np.round((Hn - meta['offset']) / meta['scale']), 0, 65535).astype('<u2')
    q.tofile(os.path.join(OUT, 'height.bin'))
    Hq = meta['offset'] + q.astype(np.float64) * meta['scale']
    meta['min'] = float(Hq.min()); meta['max'] = float(Hq.max())
    meta['kept'] = beside_walls.kept(meta)      # (the game settles the ground along the walls, but for these)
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
           'underDecks': {'cellsLowered': int(carved.sum()),
                          'meanDrop': round(float((Hc_drop[carved]).mean()), 2) if carved.any() else 0.0,
                          'structures': sorted(carve_stats, key=lambda c: -c['cells'])},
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
                             deck=deck_m, bld=bld_m, lake=lake_m, carved=carved, deck_y=deck_y, guard=guard, keep=keep, claim=claim.reshape(rows, cols), near_lvl=near_lvl, deck_core=deck_core, Wmax=Wmax, T=T, meta=meta,
                             dom=dom, editable=editable, core=core, area=area_m, anchors=anchors, riding=riding2), f)
    os.makedirs(REPORT, exist_ok=True)
    with open(os.path.join(REPORT, 'condition.json'), 'w') as f:
        json.dump(rep, f, indent=1)
    print(json.dumps({k: v for k, v in rep.items() if k != 'worstAfter'}, indent=1))
    print('worst:', rep['worstAfter'][:12])


if __name__ == '__main__':
    sys.exit(main())
