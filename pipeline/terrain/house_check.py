#!/usr/bin/env python3
"""Does the ground come out through the houses, or leave their doors in a pit (w19)? .venv/bin/python pipeline/terrain/house_check.py [--grid file.f32] [--walls file] [--top n] [--at x,z]

Every metre along every front, 0.3 and 1 m outside it: the ground as the game draws it against the half-metre survey there (where the later survey
confirms it: the bare-earth one banks up against fronts), at most 3 m before it. Not counted:
places where the survey itself steps (a wall or a light shaft beside the house), another house, a deck, and what survey_fixes laid anew."""
import argparse
import gzip
import json
import pathlib
import struct

import numpy as np
import shapely
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
from shapely import STRtree
from shapely.geometry import LineString, Polygon

from ground_check import heights
from surface import bare, surface

ROOT = pathlib.Path(__file__).resolve().parents[2]


def fronts():
    """(x, z, nx, nz, house) every metre along the footprints, n outwards; and the footprints"""
    raw = gzip.decompress((ROOT / 'public/data/buildings/footprints.bin.gz').read_bytes())
    polys, o = [], 8
    for _ in range(struct.unpack_from('<I', raw, 4)[0]):
        _, _, _, n = struct.unpack_from('<IffI', raw, o)
        ring = np.frombuffer(raw, '<f4', 2 * n, o + 16).reshape(-1, 2).astype(float)
        o += 16 + 8 * n
        if n > 2 and Polygon(ring).is_valid and Polygon(ring).area > 8:
            polys.append(shapely.geometry.polygon.orient(Polygon(ring)))
    out = []
    for h, g in enumerate(polys):
        p = np.asarray(g.exterior.coords)
        for a, b in zip(p, p[1:]):
            l = np.hypot(*(b - a))
            if l > 0.8:
                q = (np.arange(int(l)) + 0.5) / int(l) if l >= 1 else np.array([0.5])
                t = (b - a) / l
                out.append(np.column_stack([a + (b - a) * q[:, None], np.tile([t[1], -t[0], h], (len(q), 1))]))
    return np.concatenate(out), polys


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--grid'); ap.add_argument('--walls'); ap.add_argument('--fronts'); ap.add_argument('--top', type=int, default=15); ap.add_argument('--at'); ap.add_argument('--json')
    a = ap.parse_args()
    F, polys = fronts()
    F = F[(np.abs(F[:, 0]) < 1235) & (np.abs(F[:, 1]) < 1485)]
    tree = STRtree(polys)
    d = np.array([0.3, 1.0])
    X, Z = F[:, :1] + F[:, 2:3] * d, F[:, 1:2] + F[:, 3:4] * d
    o = np.arange(0.5, 3.01, 0.5)
    rx, rz = F[:, :1] + F[:, 2:3] * o, F[:, 1:2] + F[:, 3:4] * o
    ref, now = bare(rx, rz), surface(rx, rz)
    ref = np.where((np.abs(now - ref) < 0.3) | (now < ref - 0.5), np.minimum(now, ref), np.nan)      # ground that both surveys see (or only the later one)
    ok = np.isfinite(ref).sum(1) >= 2
    ref[~ok] = 0
    ok &= np.nanmax(ref, 1) - np.nanmin(ref, 1) < 0.6
    pts = shapely.points(F[:, 0] + F[:, 2] * 1.0, F[:, 1] + F[:, 3] * 1.0)
    inside = np.zeros(len(F), bool)
    inside[tree.query(pts, predicate='within')[0]] = True
    decks = [LineString([q[:2] for q in b['pts']]).buffer((b.get('width') or 6) / 2 + 1) for b in json.loads((ROOT / 'public/data/roads/bridges.json').read_text())['decks'] if len(b.get('pts') or []) > 1]
    inside[STRtree(decks).query(pts, predicate='within')[0]] = True
    ok &= ~inside
    E = heights(X, Z, a) - np.nanmedian(ref, 1)[:, None]
    up, down = np.where(ok, E.max(1), 0), np.where(ok, -E.min(1), 0)
    c = np.load(ROOT / 'data-raw/terrain/ground_check.npz')
    see = c['seen'][np.clip(np.rint((F[:, 1] + 1499) / 2).astype(int), 0, 1499), np.clip(np.rint((F[:, 0] + 1249) / 2).astype(int), 0, 1249)]
    print(f'{int(ok.sum())} m of front; ground over the survey: {int((up > 0.5).sum())} m > 0.5, {int((up > 1).sum())} > 1, {int((up > 2).sum())} > 2; '
          f'under it: {int((down > 0.5).sum())} m > 0.5, {int((down > 1).sum())} > 1, {int((down > 2).sum())} > 2')
    for name, v in (('mounds', up), ('pits', down)):
        k = np.flatnonzero(v > 0.5)
        n = connected_components(coo_matrix(cKDTree(F[k, :2]).sparse_distance_matrix(cKDTree(F[k, :2]), 3.0)), directed=False)[0] if len(k) else 0
        print(f'  {name}: {n} places')
    if a.json:
        np.save(a.json, np.column_stack([F, up, down, see]))
    for name, v in (('mounds', up), ('pits', down)):
        w, used, n = v * (see > 0) + v * 0.1, [], 0
        for k in np.argsort(-w):
            if n >= a.top or v[k] < 0.5:
                break
            if all(np.hypot(F[k, 0] - x, F[k, 1] - z) > 12 for x, z in used):
                used.append(F[k, :2]); n += 1
                print(f'  {name[:-1]} ({F[k, 0]:.0f}, {F[k, 1]:.0f}) {v[k]:.1f} m, seen {see[k]:.1f}')
    if a.at:
        x, z = map(float, a.at.split(','))
        near = np.hypot(F[:, 0] - x, F[:, 1] - z) < 20
        print(f'  at {a.at}: most over {up[near].max(initial=0):.1f}, most under {down[near].max(initial=0):.1f}')


if __name__ == '__main__':
    main()
