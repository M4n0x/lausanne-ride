"""Quay walls along the urban shoreline of the core (Ouchy, Quai de Belgique, harbours).

Marching squares on the 2 m water signed-distance grid (public/data/water/mask.bin.gz, sd = 0 is the
midpoint between the last land and first lake vertex). A shoreline segment becomes a wall when
  - the land just inland is at most 6 m above the lake (beaches are excluded by tag), and
  - it's urban: within 25 m of an OSM highway / building / pier, or inside a marina, and
  - the survey shows no even bank there (banks(), w19), and
  - it's not a beach, breakwater (riprap) or slipway, nor stones, gravel or a ramp in pipeline/shore/traced.json (w19), nor the bank of a channel (build_mask.py): walls stand there.
The harbours between x -1249 and -400 have measured edges instead (w19: `quays` and `moles` in pipeline/shore/traced.json): they end the file.
Run after build_mask.py:  .venv/bin/python -I pipeline/water/build_quays.py

Output public/data/water/quays.bin.gz: int16 LE records [x0, z0, x1, z1, top] per segment;
x/z in 0.05 m units (local frame), top = wall top above lake level in cm. Segments are oriented so
the land is on the right: inland normal = normalize(-(z1 - z0), x1 - x0)... see src/world/water/quays.js.
Also public/data/water/urban.bin.gz: u8 grid (8 m) 0..255 = "near a quay wall" for the water shader
(opaque water at walls; beaches keep the see-through shallows).
"""
import gzip, json, os, sys
import numpy as np
from pyproj import Transformer
from scipy import ndimage
from shapely.geometry import LineString, Point, Polygon
from shapely.strtree import STRtree

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'public/data/water')
sys.path.insert(0, os.path.join(ROOT, 'pipeline', 'shore'))
from shore import edge_segments, no_quay  # noqa: E402
OE, ON = 2538250, 1151750
TO = Transformer.from_crs(4326, 2056, always_xy=True)
URBAN_DIST = 25.0
EXCLUDE_DIST = 6.0
MIN_STEP, MAX_STEP = -1.0, 6.0  # urban shores get a wall even where the DTM ramps into the lake
URBAN_RES = 8
BANK_LOW, BANK_RISE, BANK_ROUND = 1.2, 1.0, 5.0      # m: see banks()
STUMP = 14.0       # m: a shorter bank is none, and a shorter piece of quay left over beside one goes too: it is not drawn (src/world/water)


def local(geom):
    lon = np.array([p['lon'] for p in geom]); lat = np.array([p['lat'] for p in geom])
    e, n = TO.transform(lon, lat)
    return list(zip(e - OE, ON - n))


def osm_features():
    d = json.load(open(os.path.join(ROOT, 'data-raw/osm/osm.json')))
    urban, exclude, marinas = [], [], []
    for el in d['elements']:
        t = el.get('tags', {})
        geoms = []
        if el['type'] == 'way' and el.get('geometry'):
            geoms = [local(el['geometry'])]
        elif el['type'] == 'relation':
            geoms = [local(m['geometry']) for m in el.get('members', []) if m.get('geometry') and m.get('role') in ('outer', '')]
        for pts in geoms:
            if len(pts) < 2:
                continue
            closed = len(pts) >= 4 and pts[0] == pts[-1]
            if t.get('natural') == 'beach' or t.get('man_made') == 'breakwater' or t.get('leisure') == 'slipway':
                exclude.append(Polygon(pts).buffer(0) if closed else LineString(pts))
            elif t.get('leisure') == 'marina':
                marinas.append(Polygon(pts).buffer(0) if closed else LineString(pts).buffer(30))
            elif 'highway' in t or 'building' in t or t.get('man_made') in ('pier', 'quay'):
                urban.append(LineString(pts))
    return urban, exclude, marinas


def marching_squares(sd, x0, z0, res):
    """Segments of the sd = 0 iso-line, oriented with land (sd < 0) on the right."""
    a = sd[:-1, :-1]; b = sd[:-1, 1:]; c = sd[1:, 1:]; d = sd[1:, :-1]  # NW NE SE SW corners
    segs = []
    J, I = np.nonzero(((a > 0) != (b > 0)) | ((b > 0) != (c > 0)) | ((c > 0) != (d > 0)))
    for j, i in zip(J, I):
        v = [sd[j, i], sd[j, i + 1], sd[j + 1, i + 1], sd[j + 1, i]]
        p = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
        cross = []
        for k in range(4):
            va, vb = v[k], v[(k + 1) % 4]
            if (va > 0) != (vb > 0):
                t = va / (va - vb)
                pa, pb = p[k], p[(k + 1) % 4]
                cross.append((pa[0] + (pb[0] - pa[0]) * t, pa[1] + (pb[1] - pa[1]) * t))
        if len(cross) == 2:
            pairs = [cross]
        elif len(cross) == 4:  # saddle: pair by the cell centre's sign
            centre = sum(v) / 4
            pairs = [[cross[0], cross[1]], [cross[2], cross[3]]] if (centre > 0) == (v[1] > 0) else [[cross[3], cross[0]], [cross[1], cross[2]]]
        else:
            continue
        for (ia, ja), (ib, jb) in pairs:
            segs.append((x0 + ia * res, z0 + ja * res, x0 + ib * res, z0 + jb * res))
    return np.array(segs, np.float64)


def banks(mx, mz, inx, inz, ln, lake, level=None):
    """Shoreline segments where the half-metre survey has a slope and no quay (w19): 1 to 2.5 m inland the ground lies under lake + BANK_LOW, 6 to 12 m
    inland more than BANK_RISE higher. Behind a real quay it is level right up to the wall. Such a bank got a wall wherever a path ran within
    URBAN_DIST, and the ground pass then raised it to the level of the path: a ridge up to 3 m high between the path and the water.
    Most of the shore within BANK_ROUND of a segment decides, so a real quay has no holes and a bank no stumps."""
    if level is None:
        sys.path.insert(0, os.path.join(ROOT, 'pipeline', 'terrain'))
        from surface import bare as level
    at = lambda ds: np.nanmedian([np.asarray(level(mx + inx * d, mz + inz * d), float) for d in ds], 0)
    near, far = at((1.0, 1.5, 2.0, 2.5)), at((6.0, 8.0, 10.0, 12.0))
    slope = (near < lake + BANK_LOW) & (far - near > BANK_RISE)
    out = np.zeros(len(mx), bool)
    for k in range(len(mx)):
        r = np.hypot(mx - mx[k], mz - mz[k]) < BANK_ROUND
        out[k] = ln[r & slope].sum() > 0.5 * ln[r].sum()
    for k in np.nonzero(out)[0]:        # (a corner of a real quay looks like a slope over a few metres: Quai of the gravel works, x -998)
        slope[k] = ln[out & (np.hypot(mx - mx[k], mz - mz[k]) < STUMP)].sum() > STUMP
    return out & slope


def stumps(segs, ln, keep, slope):
    """The kept segments that belong to a chain shorter than STUMP which ends at a bank."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    k = np.nonzero(keep)[0]
    q = np.round(np.concatenate([segs[k, :2], segs[k, 2:]]), 3)
    _, node = np.unique(q, axis=0, return_inverse=True)
    a, b, n = node.ravel()[:len(k)], node.ravel()[len(k):], node.max() + 1
    c = connected_components(coo_matrix((np.ones(len(k)), (a, b)), shape=(n, n)), directed=False)[1][a]
    out = np.zeros(len(segs), bool)
    ends = {tuple(p) for p in np.round(np.concatenate([segs[slope, :2], segs[slope, 2:]]), 3)}
    at = np.array([tuple(p) in ends or tuple(r) in ends for p, r in zip(q[:len(k)], q[len(k):])])
    out[k] = (np.bincount(c, ln[k])[c] < STUMP) & (np.bincount(c, at)[c] > 0)
    return out


def main():
    meta = json.load(open(os.path.join(OUT, 'meta.json')))
    raw = np.frombuffer(gzip.decompress(open(os.path.join(OUT, meta['file']), 'rb').read()), np.uint8)
    enc = meta['encoding']
    sd = (raw.reshape(meta['rows'], meta['cols']).astype(np.float64) - enc['offset']) / enc['scale']
    x0, z0, res = meta['x0'], meta['z0'], meta['res']
    tm = json.load(open(os.path.join(ROOT, 'public/data/terrain/meta.json')))
    h = (tm['offset'] + np.fromfile(os.path.join(ROOT, 'public/data/terrain/height.bin'), '<u2') * tm['scale']).reshape(tm['rows'], tm['cols'])
    lake = tm['lakeLevel']

    segs = marching_squares(sd, x0, z0, res)
    print('shoreline segments', len(segs))
    mx = (segs[:, 0] + segs[:, 2]) / 2; mz = (segs[:, 1] + segs[:, 3]) / 2
    # inland normal from the sd gradient; orient segments so the land is on the right
    gz, gx = np.gradient(sd)
    fi = (mx - x0) / res; fj = (mz - z0) / res
    nx = -ndimage.map_coordinates(gx, [fj, fi], order=1); nz = -ndimage.map_coordinates(gz, [fj, fi], order=1)
    dx = segs[:, 2] - segs[:, 0]; dz = segs[:, 3] - segs[:, 1]
    right = np.stack([-dz, dx], 1)  # (−dz, dx): right of the direction in the x-east / z-south frame
    flip = (right[:, 0] * nx + right[:, 1] * nz) < 0
    segs[flip] = segs[flip][:, [2, 3, 0, 1]]
    dx = segs[:, 2] - segs[:, 0]; dz = segs[:, 3] - segs[:, 1]
    ln = np.hypot(dx, dz) + 1e-9
    inx, inz = -dz / ln, dx / ln

    def ground(px, pz):
        return ndimage.map_coordinates(h, [(pz - tm['z0']) / tm['res'], (px - tm['x0']) / tm['res']], order=1, mode='nearest')
    step = np.max([ground(mx + inx * t, mz + inz * t) for t in (1.2, 2.0, 3.0)], axis=0) - lake
    top = ground(mx + inx * 1.2, mz + inz * 1.2) - lake  # first land vertex ~1 m inland of the sd = 0 line
    top = np.maximum(top, np.minimum(step, 1.6))

    urban, exclude, marinas = osm_features()
    tu, te, tmn = STRtree(urban), STRtree(exclude), STRtree(marinas)
    channels = [Polygon(list(zip(q[::2], q[1::2]))).buffer(1.6) for q in meta.get('channels', [])]
    keep = np.zeros(len(segs), bool)
    slope = banks(mx, mz, inx, inz, ln, lake)
    for k in range(len(segs)):
        if slope[k] or not (MIN_STEP <= step[k] <= MAX_STEP):
            continue
        if any(b.contains(Point(mx[k], mz[k])) for b in channels):
            continue
        if no_quay(Point(mx[k], mz[k])):
            continue
        p = Point(mx[k] + inx[k] * 3, mz[k] + inz[k] * 3)
        if te.query(p, predicate='dwithin', distance=EXCLUDE_DIST).size:
            continue
        if tu.query(p, predicate='dwithin', distance=URBAN_DIST).size or tmn.query(p, predicate='intersects').size:
            keep[k] = True
    gone = stumps(segs, ln, keep, slope)
    print(f'{ln[slope].sum():.0f} m of shore are a bank, {ln[gone].sum():.0f} m in pieces under {STUMP:.0f} m left out')
    keep &= ~gone
    w = segs[keep]; wt = top[keep].copy()
    # smooth the wall top along the shoreline chains (no stair steps), never far below the ground
    ends = {}
    for k, s in enumerate(w):
        for p in ((round(s[0], 3), round(s[1], 3)), (round(s[2], 3), round(s[3], 3))):
            ends.setdefault(p, []).append(k)
    nbr = [[] for _ in range(len(w))]
    for ks in ends.values():
        for a in ks:
            nbr[a] += [b for b in ks if b != a]
    orig = wt.copy()
    for _ in range(12):
        avg = np.array([wt[nb].mean() if nb else wt[k] for k, nb in enumerate(nbr)])
        wt = np.maximum(0.5 * wt + 0.5 * avg, orig - 0.12)
    # smooth the line itself (the 2 m grid contour has 45° stair steps); shared endpoints stay shared
    keys = list(ends.keys())
    kid = {p: i for i, p in enumerate(keys)}
    P = np.array(keys, np.float64)
    seg_ends = np.array([[kid[(round(s[0], 3), round(s[1], 3))], kid[(round(s[2], 3), round(s[3], 3))]] for s in w])
    adj = [[] for _ in keys]
    for a, b in seg_ends:
        adj[a].append(b); adj[b].append(a)
    inner = np.array([len(x) == 2 for x in adj])  # chain ends / junctions stay put
    for _ in range(6):
        Q = P.copy()
        for i in np.nonzero(inner)[0]:
            Q[i] = 0.5 * P[i] + 0.25 * (P[adj[i][0]] + P[adj[i][1]])
        P = Q
    w = np.concatenate([P[seg_ends[:, 0]], P[seg_ends[:, 1]]], 1)
    print('quay segments', int(keep.sum()), 'length m', float(ln[keep].sum()))
    rec = np.stack([np.round(w[:, 0] / 0.05), np.round(w[:, 1] / 0.05), np.round(w[:, 2] / 0.05), np.round(w[:, 3] / 0.05),
                    np.round(np.clip(wt, 0.45, 6.0) * 100)], 1).astype('<i2')
    # (w19) the measured edges of the harbours come last: drawn and ridden on from shore.json, the steps of the ground read them here
    seg = np.array(edge_segments())
    own = np.c_[np.round(seg[:, :4] / 0.05), np.round(seg[:, 4] * 100)].astype('<i2')
    own = own[(own[:, 0] != own[:, 2]) | (own[:, 1] != own[:, 3])]
    rec = np.concatenate([rec, own])
    print('measured edges', len(own), 'pieces,', round(float(np.hypot(seg[:, 2] - seg[:, 0], seg[:, 3] - seg[:, 1]).sum())), 'm')
    gz = gzip.compress(rec.tobytes(), 9, mtime=0)
    open(os.path.join(OUT, 'quays.bin.gz'), 'wb').write(gz)

    # "near a quay" raster for the shader (8 m, blurred)
    ucols = int(np.ceil(meta['cols'] * res / URBAN_RES)); urows = int(np.ceil(meta['rows'] * res / URBAN_RES))
    u = np.zeros((urows, ucols), np.float32)
    ux, uz = np.r_[mx[keep], (seg[:, 0] + seg[:, 2]) / 2], np.r_[mz[keep], (seg[:, 1] + seg[:, 3]) / 2]
    ii = ((ux - x0) / URBAN_RES).astype(int).clip(0, ucols - 1); jj = ((uz - z0) / URBAN_RES).astype(int).clip(0, urows - 1)
    u[jj, ii] = 1
    u = ndimage.maximum_filter(u, 3)
    u = ndimage.gaussian_filter(u, 1.0)
    u = np.clip(u / max(u.max(), 1e-6) * 1.6, 0, 1)
    ub = (u * 255 + 0.5).astype(np.uint8)
    ugz = gzip.compress(ub.tobytes(), 9, mtime=0)
    open(os.path.join(OUT, 'urban.bin.gz'), 'wb').write(ugz)

    meta['quays'] = {'file': 'quays.bin.gz', 'count': len(rec), 'measured': len(own), 'format': 'int16 [x0,z0,x1,z1 (0.05 m), top above lake (cm)], land on the right; the last `measured` are the edges of pipeline/shore/traced.json'}
    meta['urban'] = {'file': 'urban.bin.gz', 'cols': ucols, 'rows': urows, 'res': URBAN_RES, 'x0': x0, 'z0': z0}
    json.dump(meta, open(os.path.join(OUT, 'meta.json'), 'w'), indent=1)
    print(f'quays.bin.gz {len(gz)} B, urban.bin.gz {len(ugz)} B ({ucols}x{urows})')


if __name__ == '__main__':
    main()
