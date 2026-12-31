"""SWISSIMAGE round the map: 1 m where belt_fetch.sh has it (first 900 m), else the 2.5 m tiles of fetch.py."""
import functools, os
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
E, N = 2538250, 1151750
RAW = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'data-raw')


@functools.lru_cache(400)
def tile(p):
    return np.asarray(Image.open(p).convert('RGB')) if os.path.exists(p) else None


def photo(raw, x0, z0, w, h, step):
    """w x h samples of `step` m from the north-west corner (x0, z0): float RGB 0..255"""
    out = np.zeros((h, w, 3), np.float32)
    for level, res, d in ((22, 2.5, os.path.join(RAW, 'horizon', 'image', '22')), (25, 1.0, os.path.join(raw, 'img'))):
        px, py = (E + x0 - 2420000) / res + (np.arange(w) + .5) * step / res - .5, (1350000 - N + z0) / res + (np.arange(h) + .5) * step / res - .5
        c0, c1, r0, r1 = int(px[0] // 256), int((px[-1] + 1) // 256), int(py[0] // 256), int((py[-1] + 1) // 256)
        big, ok = np.zeros(((r1 - r0 + 1) * 256, (c1 - c0 + 1) * 256, 3), np.uint8), np.zeros((r1 - r0 + 1, c1 - c0 + 1), bool)
        for r in range(r0, r1 + 1):
            for c in range(c0, c1 + 1):
                t = tile(os.path.join(d, f'{c}_{r}.jpeg'))
                if t is not None: big[(r - r0) * 256:(r - r0 + 1) * 256, (c - c0) * 256:(c - c0 + 1) * 256] = t; ok[r - r0, c - c0] = True
        y, x = np.meshgrid(py - r0 * 256, px - c0 * 256, indexing='ij'); k = ok[(np.maximum(y, 0) // 256).astype(int), (np.maximum(x, 0) // 256).astype(int)]
        for i in range(3): out[..., i] = np.where(k, ndi.map_coordinates(big[..., i].astype(np.float32), [y, x], order=1, mode='nearest'), out[..., i])
    return out
