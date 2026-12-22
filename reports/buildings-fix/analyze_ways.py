"""Per spot: how the way at the spot crosses the blocking building (buildings-fix agent). Usage:
BLD_CACHE=1 .venv/bin/python -I reports/buildings-fix/analyze_ways.py reports/buildings-fix/robot-before/stuck.json
"""
import json
import os
import sys

import numpy as np
import shapely
from shapely.geometry import LineString, Point

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'pipeline', 'buildings'))
import build as B  # noqa: E402

terrain = B.Terrain()
S = B.prepare_cached(terrain)
all_b = S['all_b']
osm_polys = [o['poly'] for o in S['osm_b'] if not o['poly'].is_empty and o['tags'].get('building') not in ('roof', 'canopy', 'carport')
             and not o['tags'].get('building:part') and o['tags'].get('location') != 'underground']
osm_u = shapely.union_all(osm_polys)
roads = json.load(open(os.path.join(ROOT, 'public/data/roads/roads.json')))
ways = {w['id']: w for w in roads['ways']}
osm = json.load(open(os.path.join(ROOT, 'data-raw/osm/osm.json')))
wtags = {el['id']: el.get('tags', {}) for el in osm['elements'] if el['type'] == 'way'}


def underside(b, line, half=0.8, step=0.5):
    """Min over samples along line (and +-half laterally) of (lowest building geometry above - terrain)."""
    tris = []
    if b['walls'] is not None:
        tris.append(b['walls'])
    tris += [rT for (_, rT, _) in b['roofs']]
    if b['floor'] is not None:
        tris.append(b['floor'])
    if not tris or line.length < 0.01:
        return None
    T = np.concatenate(tris)
    n = int(max(2, line.length / step))
    P = np.array([line.interpolate(i / (n - 1), normalized=True).coords[0] for i in range(n)])
    d = np.gradient(P, axis=0)
    d /= np.maximum(np.linalg.norm(d, axis=1), 1e-9)[:, None]
    nrm = np.column_stack([-d[:, 1], d[:, 0]])
    Q = np.concatenate([P, P + half * nrm, P - half * nrm])
    g = terrain.height(Q[:, 0], Q[:, 1])
    low = np.full(len(Q), np.inf)
    A, Bv, C = T[:, 0], T[:, 1], T[:, 2]
    nn = np.cross(Bv - A, C - A)
    ln = np.linalg.norm(nn, axis=1)
    vert = np.abs(nn[:, 1]) < 0.3 * np.maximum(ln, 1e-9)
    # horizontal-ish: barycentric in xz
    H = T[~vert]
    if len(H):
        x0, z0 = H[:, 0, 0], H[:, 0, 2]
        e1x, e1z = H[:, 1, 0] - x0, H[:, 1, 2] - z0
        e2x, e2z = H[:, 2, 0] - x0, H[:, 2, 2] - z0
        det = e1x * e2z - e2x * e1z
        ok = np.abs(det) > 1e-9
        H, x0, z0, e1x, e1z, e2x, e2z, det = H[ok], x0[ok], z0[ok], e1x[ok], e1z[ok], e2x[ok], e2z[ok], det[ok]
        for qi, (qx, qz) in enumerate(Q):
            px, pz = qx - x0, qz - z0
            u = (px * e2z - e2x * pz) / det
            v = (e1x * pz - px * e1z) / det
            m = (u >= -1e-6) & (v >= -1e-6) & (u + v <= 1 + 1e-6)
            if m.any():
                y = H[m, 0, 1] + u[m] * (H[m, 1, 1] - H[m, 0, 1]) + v[m] * (H[m, 2, 1] - H[m, 0, 1])
                low[qi] = min(low[qi], y.min())
    W = T[vert]
    if len(W):
        # each vertical triangle: project to its own plane (s along xz direction, y); at each sample point
        # within 0.35 m of the plane, the triangle's lowest y at that s
        for t in W:
            a, b2, c = t
            dx, dz = c[0] - a[0], c[2] - a[2]
            if abs(b2[0] - a[0]) + abs(b2[2] - a[2]) > abs(dx) + abs(dz):
                dx, dz = b2[0] - a[0], b2[2] - a[2]
            L = np.hypot(dx, dz)
            if L < 1e-6:
                continue
            ux, uz = dx / L, dz / L
            s = (t[:, 0] - a[0]) * ux + (t[:, 2] - a[2]) * uz
            rx, rz = Q[:, 0] - a[0], Q[:, 1] - a[2]
            sq = rx * ux + rz * uz
            dq = np.abs(-rx * uz + rz * ux)
            m = (dq < 0.35) & (sq >= s.min() - 0.05) & (sq <= s.max() + 0.05)
            if not m.any():
                continue
            # lowest y of the triangle at sq: min over edges' y at that s
            ys = []
            for i, j in ((0, 1), (1, 2), (2, 0)):
                s0, s1, y0, y1 = s[i], s[j], t[i, 1], t[j, 1]
                if abs(s1 - s0) < 1e-6:
                    ys.append(np.where(np.abs(sq[m] - s0) < 0.06, min(y0, y1), np.inf))
                    continue
                f = (sq[m] - s0) / (s1 - s0)
                ys.append(np.where((f >= -0.02) & (f <= 1.02), y0 + np.clip(f, 0, 1) * (y1 - y0), np.inf))
            yy = np.min(np.vstack(ys), axis=0)
            low[np.where(m)[0]] = np.minimum(low[np.where(m)[0]], yy)
    rel = low - g
    return float(np.min(rel))


def surf(T, Q, mode):
    """max (mode='max') / min y of non-vertical triangles above each xz point in Q; nan where none."""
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


def profile(b, line):
    n = int(max(2, line.length / 0.5))
    Q = np.array([line.interpolate(i / (n - 1), normalized=True).coords[0] for i in range(n)])
    g = terrain.height(Q[:, 0], Q[:, 1])
    R = np.concatenate([rT for (_, rT, _) in b['roofs']]) if b['roofs'] else None
    r = surf(R, Q, 'max') - g
    f = surf(b['floor'], Q, 'min') - g
    q = lambda a: 'na' if np.all(np.isnan(a)) else f"{np.nanmin(a):.1f}/{np.nanmedian(a):.1f}/{np.nanmax(a):.1f}"
    return f"roof[{q(r)}] floor[{q(f)}] noroof={np.mean(np.isnan(r)):.2f}"


stuck = json.load(open(sys.argv[1]))
cl = [c for c in stuck['clusters'] if c.get('owner') == 'buildings' and c.get('actionable')]
for c in cl:
    bid = c['blocker'].get('id') or ''
    if not bid.startswith('building:'):
        print(c['rank'], 'blocker', bid)
        continue
    b = all_b[int(bid.split(':')[1])]
    fp = b['fp']
    out = []
    for wi in c['ways'][:3]:
        w = ways.get(wi['id'])
        if not w:
            continue
        pts = np.array(w['pts']).reshape(-1, 2)
        line = LineString(pts)
        inter = line.intersection(fp)
        pieces = [g for g in getattr(inter, 'geoms', [inter]) if not g.is_empty and g.geom_type == 'LineString']
        for pc in pieces:
            if Point(c['x'], c['z']).distance(pc) > 8:
                continue
            a, e = Point(pc.coords[0]), Point(pc.coords[-1])
            ends_inside = int(a.distance(Point(pts[0])) < 0.1 or a.distance(Point(pts[-1])) < 0.1) + \
                int(e.distance(Point(pts[0])) < 0.1 or e.distance(Point(pts[-1])) < 0.1)
            of = pc.intersection(osm_u.buffer(-0.3)).length / max(pc.length, 1e-6)
            us = underside(b, pc)
            t = wtags.get(w['id'], {})
            tg = ','.join(f'{k}={t[k]}' for k in ('tunnel', 'covered', 'layer', 'indoor', 'level') if k in t)
            out.append(f"{w['kind'][:7]} L={pc.length:.1f} endsIn={ends_inside} osm={of:.2f} under={us if us is None else round(us, 1)} {profile(b, pc)} {tg}")
    print(f"{c['rank']:4d} {c['cat'][:4]} ({c['x']:7.1f},{c['z']:7.1f}) r{c['routes']} {bid} {b['kind'][:12]} A={fp.area:.0f} | " + ' ; '.join(out))
