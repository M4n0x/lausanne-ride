"""Ortho crop helper: ortho(x0,z0,x1,z1,mpp) -> PIL image from public/data/imagery/high tiles (local frame)."""
from PIL import Image
import os
ROOT = os.path.join(os.path.dirname(__file__), '..', '..')
M = 4.0
_cache = {}
def tile(cx, cz):
    k = (cx, cz)
    if k not in _cache:
        p = os.path.join(ROOT, 'public/data/imagery/high/%d_%d.webp' % (cx, cz))
        _cache[k] = Image.open(p).convert('RGB') if os.path.exists(p) else None
    return _cache[k]
def ortho(x0, z0, x1, z1, mpp=0.25):
    W, H = int((x1 - x0) / mpp), int((z1 - z0) / mpp)
    out = Image.new('RGB', (W, H), (128, 128, 128))
    for cx in range(10):
        for cz in range(12):
            bx0, bz0 = -1250 + 250 * cx - M, -1500 + 250 * cz - M
            bx1, bz1 = bx0 + 250 + 2 * M, bz0 + 250 + 2 * M
            if bx1 < x0 or bx0 > x1 or bz1 < z0 or bz0 > z1: continue
            t = tile(cx, cz)
            if t is None: continue
            s = t.size[0] / (250 + 2 * M)
            # crop the inner (non-margin) area
            ix0, iz0 = -1250 + 250 * cx, -1500 + 250 * cz
            crop = t.crop((int(M * s), int(M * s), int((M + 250) * s), int((M + 250) * s)))
            crop = crop.resize((int(250 / mpp), int(250 / mpp)))
            out.paste(crop, (int((ix0 - x0) / mpp), int((iz0 - z0) / mpp)))
    return out
