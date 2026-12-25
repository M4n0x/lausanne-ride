#!/usr/bin/env python3
"""Clean outlines round the classes of label.py -> pipeline/cover/cover.bin.gz (measured data, committed; format: src/world/terrain/cover.js)

Every edge between two classes is traced once and both sides share it, so there are no gaps and no overlaps. The steps of the cells go:
each straight run is fitted to all of its cells and neighbouring runs meet in a corner; what bends keeps short runs.

    COVER_WORK=<folder> .venv/bin/python pipeline/cover/trace.py [out.bin.gz]
"""
import gzip, json, os, pathlib, struct, sys
import numpy as np
import shapely
from multiprocessing import Pool
from scipy import ndimage as ndi

HERE = pathlib.Path(__file__).resolve().parent
WORK = os.environ.get('COVER_WORK', '')
RES, W, H, T = .25, 10000, 12000, 500                          # tiles of 125 m
TOL = 1.35                                                     # cells: an outline stays this close to its cells (34 cm)
Q = 10                                                         # steps per metre in the file
mm = lambda n: np.memmap(f'{WORK}/{n}.u8', np.uint8, 'r', shape=(H, W))
# where every pixel of a piece lies in the shade or under a crown: the usual colour of its class in the photo
USUAL = {1: (104, 118, 72), 2: (92, 104, 66), 3: (172, 166, 152), 4: (108, 98, 80), 5: (112, 112, 112), 6: (150, 147, 140)}


def refit(raw, closed, tol=TOL):
    """raw: middles of the unit steps (first and last point of an open line stay) -> corners of the runs"""
    line = shapely.simplify(shapely.linestrings(raw), tol, preserve_topology=False)
    c = shapely.get_coordinates(line)
    if closed and len(c) < 4:
        return raw if len(raw) > 3 else c
    if len(c) < 3:
        return c
    # which raw points belong to which run: the corners are raw points, in order
    at, k = [], 0
    for p in c:
        while k < len(raw) - 1 and abs(raw[k] - p).sum() > 1e-9:
            k += 1
        at.append(k)
    runs = []
    for a, b in zip(at[:-1], at[1:]):
        q = raw[a:b + 1] if b - a < 4 else raw[a + 1:b]        # long runs: without the corner cells
        m = q.mean(0); u, s, vt = np.linalg.svd(q - m, full_matrices=False)
        runs.append((m, vt[0]))
    out = c.copy()
    n = len(runs)
    for i in range(0 if closed else 1, n):
        (m0, d0), (m1, d1) = runs[i - 1], runs[i]
        cr = d0[0] * d1[1] - d0[1] * d1[0]
        p = c[i]
        if abs(cr) > .3:
            t = ((m1[0] - m0[0]) * d1[1] - (m1[1] - m0[1]) * d1[0]) / cr
            x = m0 + t * d0
        else:
            x = ((m0 + ((p - m0) @ d0) * d0) + (m1 + ((p - m1) @ d1) * d1)) / 2
        if np.hypot(*(x - p)) < 2.4:
            out[i] = x
    if closed:
        out[-1] = out[0]
    return out


def tile(k):
    a, b = k // (W // T) * T, k % (W // T) * T
    L = np.array(mm('label')[a:a + T, b:b + T])
    if not L.any():
        return []
    P = np.zeros((T + 2, T + 2), np.uint8); P[1:-1, 1:-1] = L
    seg = []
    j, i = np.nonzero(P[:, :-1] != P[:, 1:]); seg.append(np.c_[i, j - 1, i, j])             # upright unit edges, corner coordinates
    j, i = np.nonzero(P[:-1, :] != P[1:, :]); seg.append(np.c_[i - 1, j, i, j])
    s = np.concatenate(seg).astype(float)
    arcs = shapely.get_parts(shapely.line_merge(shapely.multilinestrings(shapely.linestrings(s.reshape(-1, 2, 2)))))
    lines = []
    hidden = np.zeros((T + 2, T + 2), bool)                     # under a street or a house nobody sees the outline: few points will do
    hidden[1:-1, 1:-1] = (np.array(mm('drawn')[a:a + T, b:b + T]) > 0) | (np.array(mm('built')[a:a + T, b:b + T]) > 0) | (L == 0)
    tall = np.array(mm('top')[a:a + T, b:b + T]) > 18
    for g in arcs:
        c = shapely.get_coordinates(g)
        if (c[:, 0] == c[0, 0]).all() or (c[:, 1] == c[0, 1]).all():
            lines.append(c[[0, -1]]); continue
        mid = (c[:-1] + c[1:]) / 2
        # along the tile's own border nothing moves
        rim = ((c == 0) | (c == T)).any(1)
        if rim.all():
            lines.append(shapely.get_coordinates(shapely.simplify(g, 0))); continue
        closed = (c[0] == c[-1]).all()
        i, j = mid[:, 0], mid[:, 1]
        crown = tall[np.clip(j, 0, T - 1).astype(int), np.clip(i, 0, T - 1).astype(int)].mean() > .6         # there the edge is only roughly known
        unseen = hidden[np.floor(j + .75).astype(int), np.floor(i + .75).astype(int)] | hidden[np.floor(j + 1.25).astype(int), np.floor(i + 1.25).astype(int)]
        lines.append(refit(np.r_[mid, mid[:1]] if closed else np.r_[c[:1], mid, c[-1:]], closed, 4. if unseen.mean() > .85 else 2.6 if crown else TOL))
    net = shapely.union_all(shapely.linestrings(np.concatenate(lines), indices=np.repeat(np.arange(len(lines)), [len(l) for l in lines])))
    polys = shapely.get_parts(shapely.polygonize(shapely.get_parts(net)))
    at = shapely.get_coordinates(shapely.point_on_surface(polys))
    u, v = np.clip(at[:, 0].astype(int), 0, T - 1), np.clip(at[:, 1].astype(int), 0, T - 1)
    cls = L[v, u]
    # the colour of each piece: the middle value of the pixels that show the ground in the light
    comp, n = np.zeros(L.shape, np.int32), 0
    for c in range(1, 7):
        l, m = ndi.label(L == c); comp[l > 0] = l[l > 0] + n; n += m
    rgb = [np.array(mm(c)[a:a + T, b:b + T]) for c in 'rgb']
    lit = (np.array(mm('top')[a:a + T, b:b + T]) < 4) & (sum(c.astype(int) for c in rgb) > 170)
    ids = np.arange(1, n + 1)
    cnt = ndi.sum_labels(lit, comp, ids) if n else []
    med = [ndi.median(c, np.where(lit, comp, 0), ids) for c in rgb] if n else []
    paved = ndi.sum_labels(np.array(mm('square')[a:a + T, b:b + T]) > 0, comp, ids) if n else []        # cells of it inside a paved square
    out = []
    for g, c, q in zip(polys, cls, comp[v, u]):
        if c == 0:
            continue
        col = tuple(int(m[q - 1]) for m in med) if cnt[q - 1] > 24 else USUAL[int(c)]
        rings = [shapely.get_coordinates(r) for r in [g.exterior, *g.interiors]]
        rings = [np.clip(np.round(r[:-1] * RES * Q), 0, T * RES * Q).astype(int) for r in rings]
        rings = [r[(r != np.roll(r, 1, 0)).any(1)] for r in rings]
        rings = [r for r in rings if len(r) >= 3]
        if rings:
            out.append((k, int(c), col, rings, bool(paved[q - 1] > 8)))
    return out


def pack(items):
    """CVR3, little endian. u32 pieces, rings, refs, arcs, points. Per piece u16 tile, u8 class, r, g, b, u16 rings. Per ring u16 arcs, u16 x, u16 z of its
    first corner in its tile (0 when its first arc is known already). Per arc of a ring u16: 0 = a new one, else how many arcs ago the neighbour
    drew it (it runs backwards here). Per new arc u16 steps. Then the steps (zigzag u16). Every u16 list: all low bytes, then all high bytes."""
    head, nref, start, refs, nstep, steps = [], [], [], [], [], []
    for k in sorted({i[0] for i in items}):
        mine, number, deg = [i for i in items if i[0] == k], {}, {}
        for _, _, _, rings, _ in mine:                            # corners where more than two outlines meet
            for r in rings:
                for p, q, o in zip(map(tuple, r), map(tuple, np.roll(r, -1, 0)), map(tuple, np.roll(r, 1, 0))):
                    deg.setdefault(p, set()).update((q, o))
        for _, c, col, rings, _ in mine:
            head.append((k, c, *col, len(rings)))
            for r in rings:
                r = [tuple(int(v) for v in p) for p in r]
                cut = [i for i, p in enumerate(r) if len(deg[p]) > 2] or [r.index(min(r))]
                arcs = [tuple(r[m % len(r)] for m in range(i, j + 1)) for i, j in zip(cut, cut[1:] + [cut[0] + len(r)])]
                nref.append(len(arcs))
                start.append(arcs[0][0] if arcs[0][::-1] not in number else (0, 0))
                for a in arcs:
                    old = number.get(a[::-1])
                    refs.append(0 if old is None else len(nstep) - old)
                    if old is None:
                        number[a] = len(nstep); nstep.append(len(a) - 1); steps.append(np.diff(np.array(a), axis=0))
    def two(a):
        a = np.asarray(a, np.int64); assert a.min() >= 0 and a.max() < 65536
        return (a & 255).astype(np.uint8).tobytes() + (a >> 8).astype(np.uint8).tobytes()
    zz = lambda d: np.where(d >= 0, 2 * d, -2 * d - 1)
    head, start, d = np.array(head, np.int64), np.array(start), zz(np.concatenate(steps))
    b = b'CVR3' + struct.pack('<5I', len(head), len(nref), len(refs), len(nstep), len(d)) + two(head[:, 0]) + b''.join(head[:, i].astype(np.uint8).tobytes() for i in range(1, 5)) + two(head[:, 5]) \
        + two(nref) + two(start[:, 0]) + two(start[:, 1]) + two(refs) + two(nstep) + two(d[:, 0]) + two(d[:, 1])
    return gzip.compress(b, 9, mtime=0)


def lawns(items, kind):
    """The lawns (1) or beds (2) that lie in the paved squares, one outline each across the tiles: build_roads.py cuts them out of the paving.
    No more of them than that: up to a metre beyond the square, and a hand (0.15 m) under the edge of a way."""
    P = []
    for k, c, _, rings, paved in items:
        if c == kind and paved:
            o = np.array([-1250 + k % (W // T) * T * RES, -1500 + k // (W // T) * T * RES])
            P.append(shapely.make_valid(shapely.Polygon(rings[0] / Q + o, [r / Q + o for r in rings[1:]])))
    sq = ndi.binary_dilation(np.asarray(mm('square')).reshape(H // 4, 4, W // 4, 4).max((1, 3)) > 0, np.ones((3, 3)))        # square metres
    e = np.diff(np.pad(sq, ((0, 0), (1, 1))).astype(np.int8), axis=1); (j, a), (_, b) = np.nonzero(e == 1), np.nonzero(e == -1)
    squares = shapely.box(a - 1250., j - 1500., b - 1250., j - 1499.)
    ways = shapely.polygons(np.fromfile(f'{WORK}/surfaces.bin', '<f4').reshape(-1, 3, 2).astype(float)); ways = ways[shapely.area(ways) > 1e-4]
    trees = shapely.STRtree(squares), shapely.STRtree(ways); out = []
    for g in shapely.get_parts(shapely.union_all(P, grid_size=.05).buffer(.02).simplify(.03)):
        on, under = (t.geometries[t.query(g, 'intersects')] for t in trees)
        g = g & shapely.union_all(on)
        if len(under):
            g = g - shapely.union_all(under, grid_size=.01).buffer(.05).buffer(-.2, join_style='mitre')
        out += [p for p in shapely.get_parts(g.buffer(-.2).buffer(.2, join_style='mitre').simplify(.03)) if p.geom_type == 'Polygon' and p.area > 2.5]
    return [[[round(float(v), 2) for v in shapely.get_coordinates(r).ravel()] for r in (g.exterior, *g.interiors)] for g in out]


if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else str(HERE / 'cover.bin.gz')
    with Pool(int(os.environ.get('COVER_PROCS', 5))) as pool:
        items = [i for t in pool.imap(tile, range((W // T) * (H // T)), chunksize=6) for i in t]
    cut, beds = lawns(items, 1), lawns(items, 2)
    (pathlib.Path(out).parent / 'lawns.json').write_text(json.dumps({'source': 'pipeline/cover/trace.py', 'lawns': cut, 'beds': beds}, separators=(',', ':')) + '\n')
    print(len(cut), 'lawns,', len(beds), 'beds in paved squares')
    data = pack(items)
    pathlib.Path(out).write_bytes(data)
    print(len(items), 'pieces,', sum(len(r) for i in items for r in i[3]), 'points,', len(data), 'bytes', {c: sum(i[1] == c for i in items) for c in range(1, 7)})
