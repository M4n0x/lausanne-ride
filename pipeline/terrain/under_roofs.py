"""Under a house the ground stays below its roof (w19).

The 2 m grid goes on under the houses, up the hill they stand in. Where a low wing leans on a high house, or two houses stand at two levels, a
vertex of the upper level shares its triangles with cells of the lower one: they came out through the roof or the front of the wing as green
spikes (the metro entrance at the foot of the Grand-Pont, report 19). No one sees the ground in there, so every vertex inside a footprint goes
down until none of its triangles reaches the roof the laser found over them.

  .venv/bin/python -W ignore pipeline/terrain/under_roofs.py [heights.f32 | height.bin]     # how much of the ground stands above the roofs"""
import os
import sys

import numpy as np
from scipy import ndimage

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
LEAST = 2.6                          # m over the foot of its house: lower is no roof but an open court inside the footprint (the forecourt of Plateforme 10)
ROOM, HALF, IN = 0.8, 0.5, 0.7       # m: between ground and roof; grid of the look at the roofs; so far inside a footprint a point counts
OPEN = 0.35                          # m: so close together both surveys saw the ground itself


def roof(x, z):
    """The roof (m) the laser of 2025 saw at these points, inf where it saw the open ground: many outlines reach past the wall of the house. The paving
    before the children's hospital, 3 m of it inside the outline, counted as a roof, and the ground went down 0.8 to 3 m under itself."""
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'buildings'))
    import seen_roofs
    from surface import bare, surface
    s = surface(x, z)
    with np.errstate(invalid='ignore'):
        return np.where((np.abs(s - bare(x, z)) < OPEN) & ~seen_roofs.seen(x, z), np.inf, s)


def roofs(meta, fps):
    """The roof (m) over every 0.5 m cell inside the footprints [(polygon, foot)], inf elsewhere: [rows*4, cols*4], cell (0, 0) begins at the
    first vertex. A roof under the foot of its house is a building pit of 2025: it says nothing."""
    import shapely
    n = int(meta['res'] / HALF)
    top = np.full((meta['rows'] * n, meta['cols'] * n), np.inf, np.float32)
    for g, foot in fps:
        g = g.buffer(-IN)
        if g.is_empty:
            continue
        a, b, c, d = g.bounds
        i0, i1 = (int(np.clip((v - meta['x0']) // HALF, 0, top.shape[1] - 1)) for v in (a, c))
        j0, j1 = (int(np.clip((v - meta['z0']) // HALF, 0, top.shape[0] - 1)) for v in (b, d))
        X, Z = np.meshgrid(meta['x0'] + HALF * (np.arange(i0, i1 + 1) + .5), meta['z0'] + HALF * (np.arange(j0, j1 + 1) + .5))
        m = shapely.contains_xy(g, X, Z)
        if m.any():
            s = np.full(X.shape, np.inf); s[m] = roof(X[m], Z[m])
            s = np.where(np.isfinite(s) & (s > foot + LEAST), s, np.inf)
            top[j0:j1 + 1, i0:i1 + 1] = np.minimum(top[j0:j1 + 1, i0:i1 + 1], s)
    return top


def seen(meta, H, way):
    """The vertices of the grid that would come up through a roof the laser of 2025 saw (pipeline/buildings/seen_roofs.py), with roof on all sides of them.
    way: vertices that carry one. One over the roof keeps what lies beside it, one on the street above does not (the foot of the street's wall lay
    level with the roof of the shops there and came through it)."""
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'buildings'))
    import seen_roofs
    from surface import surface
    x, z = np.meshgrid(meta['x0'] + meta['res'] * np.arange(H.shape[1]), meta['z0'] + meta['res'] * np.arange(H.shape[0]))
    under = np.all([seen_roofs.seen(x + a, z + b) for a in (-0.6, 0.6) for b in (-0.6, 0.6)], axis=0)
    top = np.full(H.shape, np.nan); top[under] = surface(x[under], z[under])
    over = np.zeros(H.shape, bool)
    for dj in (-1, 0, 1):
        for di in (-1, 0, 1):
            over |= np.roll(way, (dj, di), (0, 1)) & (np.abs(np.roll(H, (dj, di), (0, 1)) - top) < 0.5)
    with np.errstate(invalid='ignore'):
        return under & (H > top - 0.3) & ~(over & (H < top + 0.2))


def under_roofs(H, meta, fps, inside, keep, log=print):
    """inside: vertices in a footprint; keep: those that stay (ways, decks, halls). Returns a copy of H."""
    n = int(meta['res'] / HALF)
    top = ndimage.median_filter(roofs(meta, fps), 3, mode='nearest')          # (a chimney shaft, a gap in the scan)
    low = ndimage.minimum_filter(top, size=2 * n + 1, mode='nearest')[::n, ::n]    # the lowest roof within one cell of the vertex
    new = np.where(inside & ~keep & np.isfinite(low), np.minimum(H, low - ROOM), H)
    d = H - new
    log(f'under the roofs: {int((d > 0.05).sum())} vertices lowered, up to {d.max():.1f} m')
    return new


def above(H, meta, fps):
    """m2 of drawn ground above the roofs (> 0.3 m), and where it stands out most."""
    top = roofs(meta, fps); j, i = np.nonzero(np.isfinite(top))
    x, z = HALF * (i + .5) / meta['res'], HALF * (j + .5) / meta['res']
    a, b = np.minimum(x.astype(int), H.shape[1] - 2), np.minimum(z.astype(int), H.shape[0] - 2); fx, fz = x - a, z - b
    A, B, C, D = H[b, a], H[b, a + 1], H[b + 1, a], H[b + 1, a + 1]
    y = np.where(fx + fz <= 1, A + (B - A) * fx + (C - A) * fz, D + (C - D) * (1 - fx) + (B - D) * (1 - fz)) - top[j, i]
    m = y > 0.3
    return float(m.sum() * HALF * HALF), [(meta['x0'] + HALF * i[k], meta['z0'] + HALF * j[k], float(y[k])) for k in np.argsort(-y)[:4000]]


if __name__ == '__main__':
    import contextlib
    import io
    import condition_corridors as cc
    with contextlib.redirect_stdout(io.StringIO()):
        meta, H0, _ = cc.load_height()
    f = next((a for a in sys.argv[1:] if not a.startswith('-')), os.path.join(cc.OUT, 'height.bin'))
    H = np.fromfile(f, '<f4').astype(float).reshape(H0.shape) if f.endswith('.f32') else np.fromfile(f, '<u2').reshape(H0.shape) * meta['scale'] + meta['offset']
    m2, worst = above(H, meta, cc.load_footprints())
    seen = []
    for x, z, y in worst:
        if all(abs(x - a) + abs(z - b) > 12 for a, b, _ in seen):
            seen.append((x, z, y))
    print(f'{m2:.0f} m2 of ground above the roofs; worst', [(round(a, 1), round(b, 1), round(c, 1)) for a, b, c in seen[:14]])
