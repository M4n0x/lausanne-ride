"""Wind fetch of the core lake surface (Wave 6): how far the wind can blow over open water before
reaching a point. Harbour basins (Ouchy, Vieux-Port, marinas) are sheltered by their jetties: short
fetch → almost mirror-calm water; the open lake gets the full ripple field.

For every 8 m cell of the core water mask, march 32 rays up to 1.5 km over the water masks
(2 m core grid, 10 m horizon ring, open lake beyond) and average the distance to the first land.
Run after build_mask.py:  .venv/bin/python -I pipeline/water/build_fetch.py

Output public/data/water/fetch.bin.gz: u8 grid (8 m, same frame as urban.bin.gz), mean fetch / 6 m
(0..255 → 0..1530 m); 0 on land. meta.json gets a "fetch" entry.
"""
import gzip, json, os
import numpy as np
from scipy import ndimage

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'public/data/water')
RES = 8
DIRS = 32
MAX_FETCH = 1500.0
STEP = 6.0
UNIT = 6.0


def load_grid(meta, key=None):
    m = meta[key] if key else meta
    raw = np.frombuffer(gzip.decompress(open(os.path.join(OUT, m['file']), 'rb').read()), np.uint8)
    return raw.reshape(m['rows'], m['cols']).astype(np.float32), m


def main():
    meta = json.load(open(os.path.join(OUT, 'meta.json')))
    enc = meta['encoding']
    core, cm = load_grid(meta)
    core_sd = (core - enc['offset']) / enc['scale']
    ring, rm = load_grid(meta, 'ring')
    ring_sd = (ring - enc['offset']) / enc['scale']

    def is_water(x, z):
        """Vectorised water test, core grid → ring → open lake."""
        out = np.ones(x.shape, bool)
        ci = np.rint((x - cm['x0']) / cm['res']).astype(np.int64)
        cj = np.rint((z - cm['z0']) / cm['res']).astype(np.int64)
        inc = (ci >= 0) & (ci < cm['cols']) & (cj >= 0) & (cj < cm['rows'])
        out[inc] = core_sd[cj[inc], ci[inc]] > 0
        ri = np.rint((x - rm['x0']) / rm['res']).astype(np.int64)
        rj = np.rint((z - rm['z0']) / rm['res']).astype(np.int64)
        inr = ~inc & (ri >= 0) & (ri < rm['cols']) & (rj >= 0) & (rj < rm['rows'])
        out[inr] = ring_sd[rj[inr], ri[inr]] > -2.0
        return out

    x0, z0 = cm['x0'], cm['z0']
    cols = int(np.ceil((cm['cols'] - 1) * cm['res'] / RES)) + 1
    rows = int(np.ceil((cm['rows'] - 1) * cm['res'] / RES)) + 1
    xs = x0 + np.arange(cols) * RES
    zs = z0 + np.arange(rows) * RES
    X, Z = np.meshgrid(xs, zs)
    water = is_water(X, Z)
    px, pz = X[water], Z[water]
    total = np.zeros(px.shape, np.float64)
    for k in range(DIRS):
        a = 2 * np.pi * (k + 0.5) / DIRS
        dx, dz = np.cos(a), np.sin(a)
        dist = np.full(px.shape, MAX_FETCH)
        alive = np.ones(px.shape, bool)
        t = STEP
        while t <= MAX_FETCH and alive.any():
            idx = np.nonzero(alive)[0]
            hit = ~is_water(px[idx] + dx * t, pz[idx] + dz * t)
            dist[idx[hit]] = t
            alive[idx[hit]] = False
            t += STEP
        total += dist
    fetch = np.zeros(X.shape, np.float32)
    fetch[water] = total / DIRS
    # a light blur: the sea state changes over tens of metres, not per cell
    w = water.astype(np.float32)
    num = ndimage.gaussian_filter(fetch, 1.5)
    den = ndimage.gaussian_filter(w, 1.5)
    fetch = np.where(water, num / np.maximum(den, 1e-3), 0)
    q = np.clip(np.rint(fetch / UNIT), 0, 255).astype(np.uint8)
    q[water & (q == 0)] = 1
    gz = gzip.compress(q.tobytes(), 9, mtime=0)
    open(os.path.join(OUT, 'fetch.bin.gz'), 'wb').write(gz)
    meta['fetch'] = {'file': 'fetch.bin.gz', 'cols': cols, 'rows': rows, 'res': RES, 'x0': x0, 'z0': z0,
                     'unit': UNIT, 'note': 'mean wind fetch over water (m) = v * unit; 0 = land'}
    json.dump(meta, open(os.path.join(OUT, 'meta.json'), 'w'), indent=1)
    sample = lambda x, z: float(fetch[int(round((z - z0) / RES)), int(round((x - x0) / RES))])
    print(f'fetch.bin.gz {len(gz)} B ({cols}x{rows}); open lake (0,1400) {sample(0, 1400):.0f} m, '
          f'Ouchy basin (-455,860) {sample(-455, 860):.0f} m, Vieux-Port (-470,850) {sample(-470, 850):.0f} m')


if __name__ == '__main__':
    main()
