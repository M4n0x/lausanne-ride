"""Crop the SWISSIMAGE orthophoto (public/data/imagery/high) to a local-coordinate box.
   .venv/bin/python pipeline/boats/ortho.py x0 z0 x1 z1 out.png [m_per_px]"""
import os, sys
from PIL import Image
ROOT = os.path.join(os.path.dirname(__file__), '..', '..')
HI = os.path.join(ROOT, 'public/data/imagery/high')
X_MIN, Z_MIN, CHUNK, MARGIN, PX = -1250, -1500, 250, 4.0, 1024
_cache = {}

def tile(cx, cz):
    k = (cx, cz)
    if k not in _cache:
        p = os.path.join(HI, f'{cx}_{cz}.webp')
        _cache[k] = Image.open(p).convert('RGB') if os.path.exists(p) else None
    return _cache[k]

def crop(x0, z0, x1, z1, mpp=0.25):
    w, h = int(round((x1 - x0) / mpp)), int(round((z1 - z0) / mpp))
    out = Image.new('RGB', (w, h), (0, 0, 0))
    span = CHUNK + 2 * MARGIN
    for cz in range(int((z0 - Z_MIN) // CHUNK), int((z1 - Z_MIN) // CHUNK) + 1):
        for cx in range(int((x0 - X_MIN) // CHUNK), int((x1 - X_MIN) // CHUNK) + 1):
            im = tile(cx, cz)
            if im is None: continue
            bx0, bz0 = X_MIN + cx * CHUNK, Z_MIN + cz * CHUNK
            ax0, az0, ax1, az1 = max(x0, bx0), max(z0, bz0), min(x1, bx0 + CHUNK), min(z1, bz0 + CHUNK)
            if ax1 <= ax0 or az1 <= az0: continue
            s = PX / span
            box = ((ax0 - bx0 + MARGIN) * s, (az0 - bz0 + MARGIN) * s, (ax1 - bx0 + MARGIN) * s, (az1 - bz0 + MARGIN) * s)
            dw, dh = int(round((ax1 - ax0) / mpp)), int(round((az1 - az0) / mpp))
            piece = im.resize((max(1, dw), max(1, dh)), Image.LANCZOS, box=box)
            out.paste(piece, (int(round((ax0 - x0) / mpp)), int(round((az0 - z0) / mpp))))
    return out

if __name__ == '__main__':
    a = sys.argv[1:]
    crop(*map(float, a[:4]), float(a[5]) if len(a) > 5 else 0.25).save(a[4])
