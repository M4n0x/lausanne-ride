#!/usr/bin/env python3
"""Mosaic swissALTI3D 2 m tiles into the game's heightfield.

Grid (see ARCHITECTURE.md "Terrain heightfield"):
  vertex (i, j) sits on swissALTI3D pixel centres: E = eMin + 1 + 2i, N = nMax - 1 - 2j
  i = 0..cols-1 (west->east), j = 0..rows-1 (north->south), row-major, j outer.
  height = offset + u16 * scale  (metres above sea level, LN02)
Outputs: public/data/terrain/height.bin (+ meta.json), data-raw/terrain_preview.png
"""
import json, os
import numpy as np
import tifffile

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
RAW = os.path.join(ROOT, 'data-raw', 'swissalti3d')
OUT = os.path.join(ROOT, 'public', 'data', 'terrain')
E_MIN, E_MAX, N_MIN, N_MAX = 2537000, 2539500, 1150250, 1153250
ORIGIN_E, ORIGIN_N = 2538250, 1151750
RES = 2.0
OFFSET, SCALE = 300.0, 0.01


def main():
    os.makedirs(OUT, exist_ok=True)
    # Assemble a mosaic of whole tiles covering the area, then crop.
    te0, te1 = E_MIN // 1000, (E_MAX - 1) // 1000
    tn0, tn1 = N_MIN // 1000, (N_MAX - 1) // 1000
    W = (te1 - te0 + 1) * 500
    H = (tn1 - tn0 + 1) * 500
    mosaic = np.full((H, W), np.nan, dtype=np.float32)
    for te in range(te0, te1 + 1):
        for tn in range(tn0, tn1 + 1):
            p = os.path.join(RAW, f'alti_2_{te}_{tn}.tif')
            a = tifffile.imread(p).astype(np.float32)
            assert a.shape == (500, 500), (p, a.shape)
            a[a < -1000] = np.nan
            col = (te - te0) * 500
            row = (tn1 - tn) * 500  # north at the top
            mosaic[row:row + 500, col:col + 500] = a
    # pixel centre of mosaic[r, c]: E = te0*1000 + 1 + 2c ; N = (tn1+1)*1000 - 1 - 2r
    c0 = (E_MIN - te0 * 1000) // 2
    c1 = (E_MAX - te0 * 1000) // 2          # exclusive
    r0 = ((tn1 + 1) * 1000 - N_MAX) // 2
    r1 = ((tn1 + 1) * 1000 - N_MIN) // 2    # exclusive
    h = mosaic[r0:r1, c0:c1]
    rows, cols = h.shape
    nan = int(np.isnan(h).sum())
    if nan:
        print('WARNING nan cells', nan)
        h = np.where(np.isnan(h), np.nanmin(h), h)
    # Lake level: the most common height among the lowest cells (flat lake surface in the DTM)
    low = h[h < 380.0]  # the lake is the dominant flat surface below 380 m
    vals, counts = np.unique(np.round(low, 2), return_counts=True)
    lake = float(vals[np.argmax(counts)])
    lake_cells = int((np.abs(h - lake) < 0.02).sum())
    q = np.clip(np.round((h - OFFSET) / SCALE), 0, 65535).astype('<u2')
    q.tofile(os.path.join(OUT, 'height.bin'))
    meta = {
        'format': 'u16le', 'cols': cols, 'rows': rows, 'res': RES,
        'offset': OFFSET, 'scale': SCALE,
        # local coords of vertex (0,0): x = E - ORIGIN_E, z = ORIGIN_N - N
        'x0': (E_MIN + 1) - ORIGIN_E, 'z0': ORIGIN_N - (N_MAX - 1),
        'lv95': {'e0': E_MIN + 1, 'n0': N_MAX - 1},
        'min': float(h.min()), 'max': float(h.max()),
        'lakeLevel': lake, 'lakeCells': lake_cells,
        'source': 'swisstopo swissALTI3D 2 m (2021), (c) swisstopo',
    }
    with open(os.path.join(OUT, 'meta.json'), 'w') as f:
        json.dump(meta, f, indent=1)
    print(json.dumps(meta, indent=1))
    # Preview: hillshade + water tint
    try:
        from PIL import Image
        gy, gx = np.gradient(h, RES)
        shade = np.clip(0.55 + (-gx * 0.7 + gy * 0.7) * 0.9, 0, 1)
        img = np.stack([shade, shade, shade], -1)
        water = np.abs(h - lake) < 0.05
        img[water] = [0.35, 0.5, 0.75]
        Image.fromarray((img * 255).astype(np.uint8)).save(os.path.join(ROOT, 'data-raw', 'terrain_preview.png'))
    except Exception as ex:  # noqa: BLE001
        print('preview failed', ex)


if __name__ == '__main__':
    main()
