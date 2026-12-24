"""The two half-metre surveys (w15).

surface(): swissSURFACE3D raster (2025), the top of whatever stands there, paving included. The 2 m terrain survey smears a
wall over 2-3 m. Here its face is half a metre wide, so this one shows on which side of a wall a path lies that was mapped
right on it. Trees and roofs hide the ground: only values that fit one of the levels beside it say anything.

bare(): swissALTI3D (2021), the ground without trees and houses (`fetch_swissalti3d.py --res 0.5`). A wall is a step in it, a
bank is a slope, also under trees. Where the ground was rebuilt since that survey (REBUILT) it gives the ground of today.
"""
import os

import numpy as np
import shapely
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
RAW = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', 'data-raw'))
SURFACE = os.path.join(RAW, 'trees', 'dsm', 'swisssurface3d-raster_2025_{}-{}_0.5_2056_5728.tif')
BARE = os.path.join(RAW, 'swissalti3d', 'alti_0.5_{}_{}.tif')
_tiles = {}

# Rebuilt since bare() was flown: inside `poly` the ground has the heights given along `line` (x, z, y; from surface(), the 2025 survey).
REBUILT = [
    # Avenue d'Echallens: the open trench of the old LEB line, filled in and sown after the line went underground in 2022
    dict(name='avenue-d-echallens',
         poly=[(-1010.2, -1227.0), (-1016.4, -1232.1), (-1025.6, -1239.8), (-1035.0, -1247.6), (-1043.9, -1255.6), (-1052.8, -1263.7),
               (-1061.7, -1272.0), (-1070.3, -1280.5), (-1082.1, -1292.8), (-1086.8, -1297.9), (-1092.2, -1304.0), (-1097.6, -1299.3),
               (-1092.8, -1292.5), (-1088.0, -1287.1), (-1076.1, -1274.8), (-1067.4, -1266.3), (-1058.2, -1257.6), (-1048.9, -1250.1),
               (-1039.7, -1242.2), (-1029.5, -1235.1), (-1019.6, -1228.2), (-1013.2, -1223.4)],
         line=[(-1012.3, -1224.6, 496.5), (-1018.4, -1229.7, 496.49), (-1027.7, -1237.3, 496.58), (-1037.1, -1245.2, 496.74),
               (-1046.0, -1253.2, 496.74), (-1055.0, -1261.3, 496.87), (-1063.9, -1269.7, 496.78), (-1072.6, -1278.3, 496.67),
               (-1084.4, -1290.6, 496.73), (-1089.2, -1295.8, 496.76), (-1094.6, -1301.9, 496.73)]),
]


def _tile(name, e, n):
    path = name.format(e, n)
    if path not in _tiles:
        _tiles[path] = np.array(Image.open(path), float) if os.path.exists(path) else None
    return _tiles[path]


def surface(x, z, name=SURFACE):
    """Height of the surface at local coordinates, NaN where there is no tile."""
    E, N = np.asarray(x, float) + 2538250, 1151750 - np.asarray(z, float)
    ke, kn = np.floor(E / 1000).astype(int), np.floor(N / 1000).astype(int)
    out = np.full(np.broadcast(E, N).shape, np.nan)
    for e, n in {(int(a), int(b)) for a, b in zip(ke.ravel(), kn.ravel())}:
        A = _tile(name, e, n)
        if A is None:
            continue
        m, r = (ke == e) & (kn == n), 1000 / A.shape[0]
        out[m] = A[np.clip((((n + 1) * 1000 - N[m]) / r).astype(int), 0, A.shape[0] - 1), np.clip(((E[m] - e * 1000) / r).astype(int), 0, A.shape[1] - 1)]
    return out


def bare(x, z):
    """Height of the ground at local coordinates, NaN where there is no tile."""
    out = surface(x, z, BARE)
    x, z = np.broadcast_arrays(np.asarray(x, float), np.asarray(z, float))
    for r in REBUILT:
        a, b = np.min(r['poly'], 0), np.max(r['poly'], 0)
        m = (x > a[0]) & (x < b[0]) & (z > a[1]) & (z < b[1])
        if not m.any():
            continue
        m[m] = shapely.contains_xy(shapely.Polygon(r['poly']), x[m], z[m])
        line = shapely.LineString([p[:2] for p in r['line']])
        at = [line.project(shapely.Point(p[:2])) for p in r['line']]
        out[m] = np.interp(shapely.line_locate_point(line, shapely.points(x[m], z[m])), at, [p[2] for p in r['line']])
    return out


def around(x, z, r=1.25):
    """(lowest, highest) surface within about r m of each point, NaN without a tile. Cars and trees raise both, but the ground
    is never over the highest; in the open it is never under the lowest."""
    lo, hi = np.full(np.shape(x), np.inf), np.full(np.shape(x), -np.inf)
    k = np.arange(-r + 0.25, r, 0.5)
    for dx in k:
        for dz in k:
            v = surface(x + dx, z + dz)
            lo, hi = np.minimum(lo, v), np.maximum(hi, v)   # (NaN stays NaN)
    return lo, hi
