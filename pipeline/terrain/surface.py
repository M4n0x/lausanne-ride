"""The two half-metre surveys (w15).

surface(): swissSURFACE3D raster (2025), the top of whatever stands there, paving included. The 2 m terrain survey smears a
wall over 2-3 m. Here its face is half a metre wide, so this one shows on which side of a wall a path lies that was mapped
right on it. Trees and roofs hide the ground: only values that fit one of the levels beside it say anything.

bare(): swissALTI3D (2021), the ground without trees and houses (`fetch_swissalti3d.py --res 0.5`). A wall is a step in it, a
bank is a slope, also under trees.
"""
import os

import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
RAW = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', 'data-raw'))
SURFACE = os.path.join(RAW, 'trees', 'dsm', 'swisssurface3d-raster_2025_{}-{}_0.5_2056_5728.tif')
BARE = os.path.join(RAW, 'swissalti3d', 'alti_0.5_{}_{}.tif')
_tiles = {}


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
    return surface(x, z, BARE)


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
