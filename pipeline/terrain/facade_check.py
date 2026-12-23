"""Facade wedge check (Wave 11): how often does the rendered terrain rise out through a building wall?

For every footprint edge, every 1 m along it, sample the rendered surface (the triangulation of
src/core/heightfield.js getHeight / src/world/terrain/geometry.js) at 0.1, 0.5, 1, 1.5, 2 and 2.5 m
outside the wall. The street-side ground is the surface 3 m out (extrapolated towards the wall with
the grade between 3 and 5 m out where the ground falls away from the wall). A sample more than TOL above that line is a wedge (a triangle whose
inside corner, under the building, stands higher than the pavement).

Samples whose 0.1, 1.5, 3 or 5 m point lies in another footprint (party walls, courtyards narrower than
5 m) or below lake + 0.5 m are skipped.

    .venv/bin/python pipeline/terrain/facade_check.py [height.bin] [--json out.json]
"""
import json, os, sys
import numpy as np
import shapely
from shapely.strtree import STRtree

sys.path.insert(0, os.path.dirname(__file__))
import condition_corridors as cc  # noqa: E402

TOL = 0.1
DS = np.array([0.1, 0.5, 1.0, 1.5, 2.0, 2.5])


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    out = sys.argv[sys.argv.index('--json') + 1] if '--json' in sys.argv else None
    if out in args:
        args.remove(out)
    with open(os.path.join(cc.OUT, 'meta.json')) as f:
        meta = json.load(f)
    hb = args[0] if args else os.path.join(cc.OUT, 'height.bin')
    H = np.fromfile(hb, '<u2').reshape(meta['rows'], meta['cols']) * meta['scale'] + meta['offset']
    grid = cc.Grid(meta, H)
    lake = float(meta.get('lakeLevel', 372.13))
    fps = cc.load_footprints()
    polys = [pg for pg, _ in fps]
    tree = STRtree(polys)

    X, Z, NX, NZ, B = [], [], [], [], []
    for b, pg in enumerate(polys):
        geoms = getattr(pg, 'geoms', [pg])
        for g in geoms:
            for ring in [g.exterior]:
                c = np.asarray(ring.coords)
                # outward normal: exterior rings of shapely polygons are not oriented; test with a probe
                for k in range(len(c) - 1):
                    (ax, az), (bx, bz) = c[k], c[k + 1]
                    L = np.hypot(bx - ax, bz - az)
                    if L < 0.5:
                        continue
                    n = max(1, int(L))
                    t = (np.arange(n) + 0.5) / n
                    tx, tz = (bx - ax) / L, (bz - az) / L
                    nx, nz = tz, -tx
                    mx, mz = ax + (bx - ax) * 0.5, az + (bz - az) * 0.5
                    if g.contains(shapely.Point(mx + nx * 0.05, mz + nz * 0.05)):
                        nx, nz = -nx, -nz
                    X.append(ax + (bx - ax) * t); Z.append(az + (bz - az) * t)
                    NX.append(np.full(n, nx)); NZ.append(np.full(n, nz)); B.append(np.full(n, b))
    X, Z, NX, NZ, B = map(np.concatenate, (X, Z, NX, NZ, B))

    # skip samples whose 0.1 m / 5 m points are inside a footprint
    def inside_any(px, pz):
        pts = shapely.points(px, pz)
        hit = np.zeros(len(px), bool)
        idx, _ = tree.query(pts, predicate='within')
        hit[idx] = True
        return hit
    ok = ~inside_any(X + NX * 0.1, Z + NZ * 0.1) & ~inside_any(X + NX * 5, Z + NZ * 5)
    if '--strict-gap' not in sys.argv:  # (w12) the 1.5-3 m points in another footprint: no street there either
        for d_ in (1.5, 3.0):
            ok &= ~inside_any(X + NX * d_, Z + NZ * d_)
    X, Z, NX, NZ, B = X[ok], Z[ok], NX[ok], NZ[ok], B[ok]

    h3 = grid.height(X + NX * 3, Z + NZ * 3)
    h5 = grid.height(X + NX * 5, Z + NZ * 5)
    keep = np.minimum(h3, h5) > lake + 0.5
    # grade towards the wall (m per m), only where the ground falls away from the wall: there it is
    # naturally higher at the wall; ground rising away from the wall is compared with h(3) itself
    g = np.maximum((h3 - h5) / 2.0, 0.0)
    worst = np.zeros(len(X)); bad = np.zeros(len(X), bool)
    for d in DS:
        h = grid.height(X + NX * d, Z + NZ * d)
        ex = h - (h3 + g * (3 - d))
        worst = np.maximum(worst, ex)
        bad |= ex > TOL
    bad &= keep
    n = int(keep.sum())
    res = {
        'edgeSamples': n,
        'wedgeSamples': int(bad.sum()),
        'wedgeShare': round(float(bad.sum()) / max(n, 1), 4),
        'over0.5m': int((bad & (worst > 0.5)).sum()),
        'over1m': int((bad & (worst > 1.0)).sum()),
        'over2m': int((bad & (worst > 2.0)).sum()),
        'buildingsWithWedges': int(len(np.unique(B[bad]))),
        'buildings': len(polys),
    }
    order = np.argsort(-np.where(bad, worst, -1))[:15]
    res['worst'] = [{'x': round(float(X[k]), 1), 'z': round(float(Z[k]), 1), 'above': round(float(worst[k]), 2)}
                    for k in order if bad[k]]
    print(json.dumps(res, indent=1))
    if out:
        with open(out, 'w') as f:
            json.dump(res, f, indent=1)


if __name__ == '__main__':
    main()
