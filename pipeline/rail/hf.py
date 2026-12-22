"""Heightfield (public/data/terrain/height.bin) sampler, same triangulation as src/core/heightfield.js."""
import json, os
import numpy as np
ROOT = os.path.join(os.path.dirname(__file__), '..', '..')
meta = json.load(open(os.path.join(ROOT, 'public/data/terrain/meta.json')))
C, R = meta['cols'], meta['rows']
H = (meta['offset'] + np.fromfile(os.path.join(ROOT, 'public/data/terrain/height.bin'), dtype='<u2').astype(np.float64) * meta['scale']).reshape(R, C)
X0, Z0, RES = meta['x0'], meta['z0'], meta['res']
def height(x, z):
    x = np.asarray(x, float); z = np.asarray(z, float)
    fx = np.clip((x - X0) / RES, 0, C - 1.001); fz = np.clip((z - Z0) / RES, 0, R - 1.001)
    i = np.floor(fx).astype(int); j = np.floor(fz).astype(int); u = fx - i; v = fz - j
    a = H[j, i]; b = H[j, i + 1]; c = H[j + 1, i]; d = H[j + 1, i + 1]
    # triangles (A,C,B) when u+v<=1 else (B,C,D)
    t1 = a + (b - a) * u + (c - a) * v
    t2 = d + (c - d) * (1 - u) + (b - d) * (1 - v)
    return np.where(u + v <= 1, t1, t2)
